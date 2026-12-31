import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const u = await requireUser();
    const search = (new URL(req.url).searchParams.get("q") || "").trim();
    const r = await q(
      `SELECT c.id, c.name, c.mobile, c.address, c.muted,
              COALESCE(SUM(CASE WHEN l.kind='baki' THEN l.amount WHEN l.kind='joma' THEN -l.amount ELSE 0 END),0) balance
       FROM dokan_customers c
       LEFT JOIN dokan_ledger l ON l.customer_id=c.id AND l.user_id=$1
       WHERE c.user_id=$1 AND ($2='' OR c.name ILIKE '%'||$2||'%' OR c.mobile ILIKE '%'||$2||'%')
       GROUP BY c.id ORDER BY c.muted ASC, balance DESC, c.name ASC`,
      [u.uid, search]
    );
    return Response.json({ ok: true, customers: r.rows.map((x) => ({ ...x, balance: Number(x.balance) })) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    // Mute / unmute a customer (archive; ledger data stays intact)
    if (b.action === "set_muted") {
      const r = await q(
        "UPDATE dokan_customers SET muted=$3 WHERE id=$1 AND user_id=$2 RETURNING id,name,mobile,address,muted",
        [Number(b.id), u.uid, !!b.muted]
      );
      if (!r.rows.length) return Response.json({ ok: false, error: "খরিদ্দার পাওয়া যায়নি" }, { status: 404 });
      return Response.json({ ok: true, customer: r.rows[0] });
    }
    const name = String(b.name || "").trim();
    if (!name) return Response.json({ ok: false, error: "খরিদ্দারের নাম দিন" }, { status: 400 });
    const r = await q(
      "INSERT INTO dokan_customers(user_id,name,mobile,address) VALUES($1,$2,$3,$4) RETURNING id,name,mobile,address,muted",
      [u.uid, name, String(b.mobile || "").trim(), String(b.address || "").trim()]
    );
    return Response.json({ ok: true, customer: { ...r.rows[0], balance: 0 } });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req) {
  try {
    const u = await requireUser();
    const id = Number(new URL(req.url).searchParams.get("id"));
    // Ledger rows go with the customer (ON DELETE CASCADE)
    const r = await q("DELETE FROM dokan_customers WHERE id=$1 AND user_id=$2 RETURNING id", [id, u.uid]);
    if (!r.rows.length) return Response.json({ ok: false, error: "খরিদ্দার পাওয়া যায়নি" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
