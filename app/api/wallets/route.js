import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

const DEFAULTS = [
  ["Cash", "cash"],
  ["Bkash", "bkash"],
  ["Nagad", "nagad"],
  ["Bank", "bank"],
];

async function list(uid) {
  let r = await q(
    `SELECT w.id, w.name, w.kind, w.opening_balance,
            w.opening_balance + COALESCE(SUM(CASE WHEN t.kind IN ('income','transfer_in') THEN t.amount
                                                  WHEN t.kind IN ('expense','transfer_out') THEN -t.amount ELSE 0 END),0) balance
     FROM dokan_wallets w
     LEFT JOIN dokan_wallet_tx t ON t.wallet_id=w.id AND t.user_id=$1
     WHERE w.user_id=$1 GROUP BY w.id ORDER BY w.id ASC`,
    [uid]
  );
  if (!r.rows.length) {
    for (const [name, kind] of DEFAULTS) {
      await q("INSERT INTO dokan_wallets(user_id,name,kind) VALUES($1,$2,$3)", [uid, name, kind]);
    }
    r = await q(
      "SELECT id,name,kind,opening_balance,opening_balance AS balance FROM dokan_wallets WHERE user_id=$1 ORDER BY id ASC",
      [uid]
    );
  }
  return r.rows.map((x) => ({ ...x, opening_balance: Number(x.opening_balance), balance: Number(x.balance) }));
}

export async function GET() {
  try {
    const u = await requireUser();
    const wallets = await list(u.uid);
    return Response.json({ ok: true, wallets, total: wallets.reduce((s, w) => s + w.balance, 0) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();

    if (b.action === "transfer") {
      const amount = Number(b.amount);
      const from = Number(b.from_id), to = Number(b.to_id);
      if (!(amount > 0) || !from || !to || from === to)
        return Response.json({ ok: false, error: "সঠিক ওয়ালেট ও টাকার পরিমাণ দিন" }, { status: 400 });
      const own = await q("SELECT id FROM dokan_wallets WHERE user_id=$1 AND id IN ($2,$3)", [u.uid, from, to]);
      if (own.rows.length !== 2) return Response.json({ ok: false, error: "ওয়ালেট পাওয়া যায়নি" }, { status: 404 });
      const note = String(b.note || "ট্রান্সফার").trim();
      await q(
        "INSERT INTO dokan_wallet_tx(user_id,wallet_id,kind,amount,category,note) VALUES($1,$2,'transfer_out',$3,'ট্রান্সফার',$4)",
        [u.uid, from, amount, note]
      );
      await q(
        "INSERT INTO dokan_wallet_tx(user_id,wallet_id,kind,amount,category,note) VALUES($1,$2,'transfer_in',$3,'ট্রান্সফার',$4)",
        [u.uid, to, amount, note]
      );
      return Response.json({ ok: true });
    }

    if (b.action === "update") {
      const r = await q(
        "UPDATE dokan_wallets SET name=$3, opening_balance=$4 WHERE id=$1 AND user_id=$2 RETURNING id,name,kind,opening_balance",
        [Number(b.id), u.uid, String(b.name || "").trim() || "Wallet", Number(b.opening_balance) || 0]
      );
      if (!r.rows.length) return Response.json({ ok: false, error: "ওয়ালেট পাওয়া যায়নি" }, { status: 404 });
      return Response.json({ ok: true, wallet: r.rows[0] });
    }

    const name = String(b.name || "").trim();
    if (!name) return Response.json({ ok: false, error: "ওয়ালেটের নাম দিন" }, { status: 400 });
    const r = await q(
      "INSERT INTO dokan_wallets(user_id,name,kind,opening_balance) VALUES($1,$2,$3,$4) RETURNING id,name,kind,opening_balance",
      [u.uid, name, String(b.kind || "cash").trim() || "cash", Number(b.opening_balance) || 0]
    );
    return Response.json({ ok: true, wallet: { ...r.rows[0], balance: Number(r.rows[0].opening_balance) } });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req) {
  try {
    const u = await requireUser();
    const id = Number(new URL(req.url).searchParams.get("id"));
    await q("DELETE FROM dokan_wallets WHERE id=$1 AND user_id=$2", [id, u.uid]);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
