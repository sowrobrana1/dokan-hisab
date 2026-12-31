import { q } from "../../../lib/db";
import { requireUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const u = await requireUser();
    const search = (new URL(req.url).searchParams.get("q") || "").trim();
    const r = await q(
      `SELECT id,name,qty,unit,buy_price,sell_price,low_at FROM dokan_products
       WHERE user_id=$1 AND ($2='' OR name ILIKE '%'||$2||'%') ORDER BY name ASC`,
      [u.uid, search]
    );
    return Response.json({ ok: true, products: r.rows });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const b = await req.json();
    if (b.action === "adjust") {
      const r = await q(
        "UPDATE dokan_products SET qty=GREATEST(0, qty+$3) WHERE id=$1 AND user_id=$2 RETURNING id,qty",
        [Number(b.id), u.uid, Number(b.delta) || 0]
      );
      if (!r.rows.length) return Response.json({ ok: false, error: "পণ্য পাওয়া যায়নি" }, { status: 404 });
      return Response.json({ ok: true, product: r.rows[0] });
    }
    const name = String(b.name || "").trim();
    if (!name) return Response.json({ ok: false, error: "পণ্যের নাম দিন" }, { status: 400 });
    const r = await q(
      `INSERT INTO dokan_products(user_id,name,qty,unit,buy_price,sell_price,low_at)
       VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,name,qty,unit,buy_price,sell_price,low_at`,
      [u.uid, name, Number(b.qty) || 0, String(b.unit || "টি").trim() || "টি",
       Number(b.buy_price) || 0, Number(b.sell_price) || 0, Number(b.low_at) || 5]
    );
    return Response.json({ ok: true, product: r.rows[0] });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req) {
  try {
    const u = await requireUser();
    const id = Number(new URL(req.url).searchParams.get("id"));
    await q("DELETE FROM dokan_products WHERE id=$1 AND user_id=$2", [id, u.uid]);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
