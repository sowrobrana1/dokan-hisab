import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const u = await requireUser();
    const customerId = Number(new URL(req.url).searchParams.get("customer_id"));
    const cust = await q("SELECT id,name,mobile,address,muted FROM dokan_customers WHERE id=$1 AND user_id=$2", [customerId, u.uid]);
    if (!cust.rows.length) return Response.json({ ok: false, error: "খরিদ্দার পাওয়া যায়নি" }, { status: 404 });
    const entries = await q(
      "SELECT id,kind,amount,note,entry_date FROM dokan_ledger WHERE user_id=$1 AND customer_id=$2 ORDER BY entry_date DESC, id DESC",
      [u.uid, customerId]
    );
    const balance = entries.rows.reduce((s, e) => s + (e.kind === "baki" ? Number(e.amount) : -Number(e.amount)), 0);
    return Response.json({ ok: true, customer: cust.rows[0], entries: entries.rows, balance });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    const amount = Number(b.amount);
    if (!["baki", "joma"].includes(b.kind) || !(amount > 0))
      return Response.json({ ok: false, error: "সঠিক টাকার পরিমাণ দিন" }, { status: 400 });
    const cust = await q("SELECT id,muted FROM dokan_customers WHERE id=$1 AND user_id=$2", [Number(b.customer_id), u.uid]);
    if (!cust.rows.length) return Response.json({ ok: false, error: "খরিদ্দার পাওয়া যায়নি" }, { status: 404 });
    if (cust.rows[0].muted)
      return Response.json({ ok: false, error: "খরিদ্দার মিউট করা আছে — আগে আনমিউট করুন" }, { status: 400 });
    const r = await q(
      "INSERT INTO dokan_ledger(user_id,customer_id,kind,amount,note,entry_date) VALUES($1,$2,$3,$4,$5,COALESCE($6,CURRENT_DATE)) RETURNING id,kind,amount,note,entry_date",
      [u.uid, Number(b.customer_id), b.kind, amount, String(b.note || "").trim(), b.entry_date || null]
    );
    return Response.json({ ok: true, entry: r.rows[0] });
  } catch (e) {
    return fail(e);
  }
}

// Edit an entry (kind / amount / note / date)
export async function PATCH(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    const amount = Number(b.amount);
    if (!["baki", "joma"].includes(b.kind) || !(amount > 0))
      return Response.json({ ok: false, error: "সঠিক টাকার পরিমাণ দিন" }, { status: 400 });
    const date = b.entry_date ? String(b.entry_date).slice(0, 10) : null;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))
      return Response.json({ ok: false, error: "সঠিক তারিখ দিন" }, { status: 400 });
    const cur = await q(
      `SELECT l.id, c.muted FROM dokan_ledger l
       JOIN dokan_customers c ON c.id=l.customer_id AND c.user_id=$2
       WHERE l.id=$1 AND l.user_id=$2`,
      [Number(b.id), u.uid]
    );
    if (!cur.rows.length) return Response.json({ ok: false, error: "হিসাব পাওয়া যায়নি" }, { status: 404 });
    if (cur.rows[0].muted)
      return Response.json({ ok: false, error: "খরিদ্দার মিউট করা আছে — আগে আনমিউট করুন" }, { status: 400 });
    const r = await q(
      `UPDATE dokan_ledger SET kind=$3, amount=$4, note=$5, entry_date=COALESCE($6,entry_date)
       WHERE id=$1 AND user_id=$2 RETURNING id,kind,amount,note,entry_date`,
      [Number(b.id), u.uid, b.kind, amount, String(b.note || "").trim(), date]
    );
    return Response.json({ ok: true, entry: r.rows[0] });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req) {
  try {
    const u = await requireUser();
    const id = Number(new URL(req.url).searchParams.get("id"));
    await q("DELETE FROM dokan_ledger WHERE id=$1 AND user_id=$2", [id, u.uid]);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
