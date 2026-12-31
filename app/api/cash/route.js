import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const u = await requireUser();
    const month = new URL(req.url).searchParams.get("month") || "";
    const r = month
      ? await q(
          "SELECT id,kind,amount,note,entry_date FROM dokan_cash WHERE user_id=$1 AND to_char(entry_date,'YYYY-MM')=$2 ORDER BY entry_date DESC,id DESC",
          [u.uid, month]
        )
      : await q(
          "SELECT id,kind,amount,note,entry_date FROM dokan_cash WHERE user_id=$1 ORDER BY entry_date DESC,id DESC LIMIT 100",
          [u.uid]
        );
    const sale = r.rows.filter((x) => x.kind === "sale").reduce((s, x) => s + Number(x.amount), 0);
    const expense = r.rows.filter((x) => x.kind === "expense").reduce((s, x) => s + Number(x.amount), 0);
    return Response.json({ ok: true, entries: r.rows, sale, expense });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    const amount = Number(b.amount);
    if (!["sale", "expense"].includes(b.kind) || !(amount > 0))
      return Response.json({ ok: false, error: "সঠিক টাকার পরিমাণ দিন" }, { status: 400 });
    const r = await q(
      "INSERT INTO dokan_cash(user_id,kind,amount,note,entry_date) VALUES($1,$2,$3,$4,COALESCE($5,CURRENT_DATE)) RETURNING id,kind,amount,note,entry_date",
      [u.uid, b.kind, amount, String(b.note || "").trim(), b.entry_date || null]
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
    await q("DELETE FROM dokan_cash WHERE id=$1 AND user_id=$2", [id, u.uid]);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
