import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

// Dhaka date (UTC+6, no DST)
function dhakaToday() {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function GET() {
  try {
    const u = requireUser();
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
    ];
    const results = [];
    for (const [sql, params] of queries) results.push(await q(sql, params));
    const [cashToday, cashMonth, ledgerToday, receivable, payable, lowStock, counts] = results;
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
    });
  } catch (e) {
    return fail(e);
  }
}
