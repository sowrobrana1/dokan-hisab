import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const u = await requireUser();
    const sp = new URL(req.url).searchParams;
    const search = (sp.get("q") || "").trim();
    const kind = sp.get("kind") || "";
    const walletId = Number(sp.get("wallet_id") || 0);
    const date = sp.get("date") || "";
    const month = sp.get("month") || "";
    const limit = Math.min(Number(sp.get("limit") || 100), 500);
    const r = await q(
      `SELECT t.id, t.wallet_id, w.name wallet_name, t.kind, t.amount, t.category, t.note, t.entry_date
       FROM dokan_wallet_tx t JOIN dokan_wallets w ON w.id=t.wallet_id AND w.user_id=$1
       WHERE t.user_id=$1
         AND ($2='' OR t.note ILIKE '%'||$2||'%' OR t.category ILIKE '%'||$2||'%' OR w.name ILIKE '%'||$2||'%')
         AND ($3='' OR t.kind=$3)
         AND ($4=0 OR t.wallet_id=$4)
         AND ($5='' OR t.entry_date=$5::date)
         AND ($6='' OR to_char(t.entry_date,'YYYY-MM')=$6)
       ORDER BY t.entry_date DESC, t.id DESC LIMIT $7`,
      [u.uid, search, kind, walletId, date, month, limit]
    );
    const income = r.rows.filter((x) => x.kind === "income").reduce((s, x) => s + Number(x.amount), 0);
    const expense = r.rows.filter((x) => x.kind === "expense").reduce((s, x) => s + Number(x.amount), 0);
    return Response.json({ ok: true, entries: r.rows, income, expense, net: income - expense });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    const amount = Number(b.amount);
    if (!["income", "expense"].includes(b.kind) || !(amount > 0))
      return Response.json({ ok: false, error: "সঠিক টাকার পরিমাণ দিন" }, { status: 400 });
    const wallet = await q("SELECT id FROM dokan_wallets WHERE id=$1 AND user_id=$2", [Number(b.wallet_id), u.uid]);
    if (!wallet.rows.length) return Response.json({ ok: false, error: "ওয়ালেট পাওয়া যায়নি" }, { status: 404 });
    const r = await q(
      `INSERT INTO dokan_wallet_tx(user_id,wallet_id,kind,amount,category,note,entry_date)
       VALUES($1,$2,$3,$4,$5,$6,COALESCE($7,CURRENT_DATE)) RETURNING id,kind,amount,category,note,entry_date`,
      [u.uid, Number(b.wallet_id), b.kind, amount,
       String(b.category || "").trim(), String(b.note || "").trim(), b.entry_date || null]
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
    await q("DELETE FROM dokan_wallet_tx WHERE id=$1 AND user_id=$2", [id, u.uid]);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
