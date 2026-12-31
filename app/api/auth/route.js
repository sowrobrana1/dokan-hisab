import { q } from "../../../lib/db";
import { hashPassword, verifyPassword, setSession, clearSession, currentUser, fail } from "../../../lib/auth";

export const dynamic = "force-dynamic";

function cleanMobile(m) {
  return String(m || "").replace(/[\s-]/g, "");
}

export async function GET() {
  const u = currentUser();
  if (!u) return Response.json({ ok: true, user: null });
  try {
    const r = await q("SELECT disabled, session_version FROM dokan_users WHERE id=$1", [u.uid]);
    if (!r.rows.length || r.rows[0].disabled || (u.sv || 0) !== (r.rows[0].session_version || 0)) {
      clearSession();
      return Response.json({ ok: true, user: null });
    }
  } catch {
    // DB hiccup: keep the session rather than logging everyone out.
  }
  return Response.json({ ok: true, user: { id: u.uid, shop: u.shop } });
}

export async function POST(req) {
  try {
    const b = await req.json();
    if (b.action === "logout") {
      clearSession();
      return Response.json({ ok: true });
    }
    const mobile = cleanMobile(b.mobile);
    const password = String(b.password || "");
    if (!/^01[3-9]\d{8}$/.test(mobile))
      return Response.json({ ok: false, error: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)" }, { status: 400 });
    if (password.length < 6)
      return Response.json({ ok: false, error: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে" }, { status: 400 });

    if (b.action === "register") {
      const shop = String(b.shop_name || "").trim();
      if (!shop) return Response.json({ ok: false, error: "দোকানের নাম দিন" }, { status: 400 });
      const exist = await q("SELECT id FROM dokan_users WHERE mobile=$1", [mobile]);
      if (exist.rows.length)
        return Response.json({ ok: false, error: "এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট আছে, লগইন করুন" }, { status: 409 });
      const r = await q(
        "INSERT INTO dokan_users(shop_name, owner_name, mobile, pass_hash, last_login_at) VALUES($1,$2,$3,$4,now()) RETURNING id, shop_name, session_version",
        [shop, String(b.owner_name || "").trim(), mobile, hashPassword(password)]
      );
      setSession(r.rows[0]);
      return Response.json({ ok: true, user: { id: r.rows[0].id, shop: r.rows[0].shop_name } });
    }

    if (b.action === "login") {
      const r = await q("SELECT id, shop_name, pass_hash, disabled, session_version FROM dokan_users WHERE mobile=$1", [mobile]);
      const user = r.rows[0];
      if (!user || !verifyPassword(password, user.pass_hash))
        return Response.json({ ok: false, error: "মোবাইল নম্বর বা পাসওয়ার্ড ভুল" }, { status: 401 });
      if (user.disabled)
        return Response.json(
          { ok: false, error: "আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। প্রয়োজনে যোগাযোগ করুন।" },
          { status: 403 }
        );
      await q("UPDATE dokan_users SET last_login_at=now() WHERE id=$1", [user.id]);
      setSession(user);
      return Response.json({ ok: true, user: { id: user.id, shop: user.shop_name } });
    }

    return Response.json({ ok: false, error: "ভুল অনুরোধ" }, { status: 400 });
  } catch (e) {
    return fail(e);
  }
}
