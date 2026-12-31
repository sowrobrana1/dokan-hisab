import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const u = await requireUser();
    const sp = new URL(req.url).searchParams;
    const supplierId = Number(sp.get("supplier_id") || 0);
    if (supplierId) {
      const sup = await q("SELECT id,name,mobile FROM dokan_suppliers WHERE id=$1 AND user_id=$2", [supplierId, u.uid]);
      if (!sup.rows.length) return Response.json({ ok: false, error: "মহাজন পাওয়া যায়নি" }, { status: 404 });
      const entries = await q(
        "SELECT id,kind,amount,note,entry_date FROM dokan_supplier_ledger WHERE user_id=$1 AND supplier_id=$2 ORDER BY entry_date DESC,id DESC",
        [u.uid, supplierId]
      );
      const balance = entries.rows.reduce((s, e) => s + (e.kind === "due" ? Number(e.amount) : -Number(e.amount)), 0);
      return Response.json({ ok: true, supplier: sup.rows[0], entries: entries.rows, balance });
    }
    const search = (sp.get("q") || "").trim();
    const r = await q(
      `SELECT s.id, s.name, s.mobile,
              COALESCE(SUM(CASE WHEN l.kind='due' THEN l.amount WHEN l.kind='pay' THEN -l.amount ELSE 0 END),0) balance
       FROM dokan_suppliers s
       LEFT JOIN dokan_supplier_ledger l ON l.supplier_id=s.id AND l.user_id=$1
       WHERE s.user_id=$1 AND ($2='' OR s.name ILIKE '%'||$2||'%' OR s.mobile ILIKE '%'||$2||'%')
       GROUP BY s.id ORDER BY balance DESC, s.name ASC`,
      [u.uid, search]
    );
    return Response.json({ ok: true, suppliers: r.rows.map((x) => ({ ...x, balance: Number(x.balance) })) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    if (b.action === "entry") {
      const amount = Number(b.amount);
      if (!["due", "pay"].includes(b.kind) || !(amount > 0))
        return Response.json({ ok: false, error: "সঠিক টাকার পরিমাণ দিন" }, { status: 400 });
      const sup = await q("SELECT id FROM dokan_suppliers WHERE id=$1 AND user_id=$2", [Number(b.supplier_id), u.uid]);
      if (!sup.rows.length) return Response.json({ ok: false, error: "মহাজন পাওয়া যায়নি" }, { status: 404 });
      const r = await q(
        "INSERT INTO dokan_supplier_ledger(user_id,supplier_id,kind,amount,note,entry_date) VALUES($1,$2,$3,$4,$5,COALESCE($6,CURRENT_DATE)) RETURNING id,kind,amount,note,entry_date",
        [u.uid, Number(b.supplier_id), b.kind, amount, String(b.note || "").trim(), b.entry_date || null]
      );
      return Response.json({ ok: true, entry: r.rows[0] });
    }
    const name = String(b.name || "").trim();
    if (!name) return Response.json({ ok: false, error: "মহাজনের নাম দিন" }, { status: 400 });
    const r = await q(
      "INSERT INTO dokan_suppliers(user_id,name,mobile) VALUES($1,$2,$3) RETURNING id,name,mobile",
      [u.uid, name, String(b.mobile || "").trim()]
    );
    return Response.json({ ok: true, supplier: { ...r.rows[0], balance: 0 } });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req) {
  try {
    const u = await requireUser();
    const sp = new URL(req.url).searchParams;
    if (sp.get("entry_id")) {
      await q("DELETE FROM dokan_supplier_ledger WHERE id=$1 AND user_id=$2", [Number(sp.get("entry_id")), u.uid]);
    } else {
      await q("DELETE FROM dokan_suppliers WHERE id=$1 AND user_id=$2", [Number(sp.get("id")), u.uid]);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
