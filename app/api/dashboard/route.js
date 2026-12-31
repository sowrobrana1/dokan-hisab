import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

// Dhaka date (UTC+6, no DST)
function dhakaToday() {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function GET() {
  try {
    const u = await requireUser();
    const today = dhakaToday();
    const monthStart = today.slice(0, 8) + "01";
    const queries = [
      [`SELECT kind, COALESCE(SUM(amount),0) s FROM dokan_cash WHERE user_id=$1 AND entry_date=$2 GROUP BY kind`, [u.uid, today]],
      [`SELECT kind, COALESCE(SUM(amount),0) s FROM dokan_cash WHERE user_id=$1 AND entry_date>=$2 GROUP BY kind`, [u.uid, monthStart]],
      [`SELECT kind, COALESCE(SUM(amount),0) s FROM dokan_ledger WHERE user_id=$1 AND entry_date=$2 GROUP BY kind`, [u.uid, today]],
      [`SELECT COALESCE(SUM(CASE WHEN kind='baki' THEN amount ELSE -amount END),0) s FROM dokan_ledger WHERE user_id=$1`, [u.uid]],
      [`SELECT COALESCE(SUM(CASE WHEN kind='due' THEN amount ELSE -amount END),0) s FROM dokan_supplier_ledger WHERE user_id=$1`, [u.uid]],
      [`SELECT id, name, qty, unit FROM dokan_products WHERE user_id=$1 AND qty<=low_at ORDER BY qty ASC LIMIT 20`, [u.uid]],
      [`SELECT (SELECT COUNT(*) FROM dokan_customers WHERE user_id=$1) customers,
                (SELECT COUNT(*) FROM dokan_products WHERE user_id=$1) products`, [u.uid]],
      [`SELECT kind, COALESCE(SUM(amount),0) s FROM dokan_wallet_tx WHERE user_id=$1 AND entry_date=$2 AND kind IN ('income','expense') GROUP BY kind`, [u.uid, today]],
      [`SELECT kind, COALESCE(SUM(amount),0) s FROM dokan_wallet_tx WHERE user_id=$1 AND entry_date>=$2 AND kind IN ('income','expense') GROUP BY kind`, [u.uid, monthStart]],
      [`SELECT COALESCE((SELECT SUM(opening_balance) FROM dokan_wallets WHERE user_id=$1),0)
              + COALESCE((SELECT SUM(CASE WHEN kind IN ('income','transfer_in') THEN amount ELSE -amount END)
                          FROM dokan_wallet_tx WHERE user_id=$1),0) s`, [u.uid]],
      [`SELECT t.id, w.name wallet_name, t.kind, t.amount, t.category, t.note, t.entry_date
        FROM dokan_wallet_tx t JOIN dokan_wallets w ON w.id=t.wallet_id AND w.user_id=$1
        WHERE t.user_id=$1 ORDER BY t.entry_date DESC, t.id DESC LIMIT 5`, [u.uid]],
    ];
    const results = [];
    for (const [sql, params] of queries) results.push(await q(sql, params));
    const [cashToday, cashMonth, ledgerToday, receivable, payable, lowStock, counts, txToday, txMonth, walletTotal, recent] = results;
    const pick = (rows, kind) => Number(rows.find((r) => r.kind === kind)?.s || 0);
    return Response.json({
      ok: true,
      today,
      sale_today: pick(cashToday.rows, "sale"),
      expense_today: pick(cashToday.rows, "expense"),
      sale_month: pick(cashMonth.rows, "sale"),
      expense_month: pick(cashMonth.rows, "expense"),
      baki_today: pick(ledgerToday.rows, "baki"),
      joma_today: pick(ledgerToday.rows, "joma"),
      total_receivable: Number(receivable.rows[0].s),
      total_payable: Number(payable.rows[0].s),
      low_stock: lowStock.rows,
      customers: Number(counts.rows[0].customers),
      products: Number(counts.rows[0].products),
      income_today: pick(txToday.rows, "income"),
      expense_tx_today: pick(txToday.rows, "expense"),
      income_month: pick(txMonth.rows, "income"),
      expense_tx_month: pick(txMonth.rows, "expense"),
      wallet_total: Number(walletTotal.rows[0].s),
      recent_tx: recent.rows,
    });
  } catch (e) {
    return fail(e);
  }
}
