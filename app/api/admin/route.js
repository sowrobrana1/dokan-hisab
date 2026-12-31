import crypto from "crypto";
import { q } from "../../../lib/db";
import {
  hashPassword,
  setAdminSession,
  clearAdminSession,
  isAdmin,
  requireAdmin,
  fail,
} from "../../../lib/auth";

export const dynamic = "force-dynamic";

// Simple in-memory throttle for admin password guesses (per IP).
// Serverless instances don't share this, but combined with the delay
// below it makes brute force impractical.
const attempts = new Map(); // ip -> { count, until }
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

function clientIp(req) {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0].trim() || "unknown";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function passwordMatches(given) {
  const expected = process.env.ADMIN_PASSWORD || "";
  const a = crypto.createHash("sha256").update(String(given || "")).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req) {
  try {
    if (!process.env.ADMIN_PASSWORD)
      return Response.json({ ok: true, admin: false, configured: false });
    if (!isAdmin()) return Response.json({ ok: true, admin: false, configured: true });

    const search = (new URL(req.url).searchParams.get("q") || "").trim();

    const stats = await q(`
      SELECT
        (SELECT count(*) FROM dokan_users)::int AS total_users,
        (SELECT count(*) FROM dokan_users WHERE disabled)::int AS disabled_users,
        (SELECT count(*) FROM dokan_users
          WHERE (created_at AT TIME ZONE 'Asia/Dhaka')::date
              = (now() AT TIME ZONE 'Asia/Dhaka')::date)::int AS new_today,
        (SELECT count(*) FROM dokan_users
          WHERE created_at >= now() - interval '7 days')::int AS new_week,
        (SELECT count(*) FROM dokan_customers)::int AS total_customers,
        (SELECT count(*) FROM dokan_ledger)::int AS total_ledger,
        (SELECT count(*) FROM dokan_wallet_tx)::int AS total_tx,
        (SELECT count(*) FROM dokan_products)::int AS total_products,
        (SELECT count(*) FROM dokan_suppliers)::int AS total_suppliers
    `);

    const users = await q(
      `SELECT u.id, u.shop_name, u.owner_name, u.mobile, u.disabled,
              u.created_at, u.last_login_at,
              GREATEST(
                u.last_login_at,
                (SELECT max(created_at) FROM dokan_ledger WHERE user_id = u.id),
                (SELECT max(created_at) FROM dokan_wallet_tx WHERE user_id = u.id),
                (SELECT max(created_at) FROM dokan_customers WHERE user_id = u.id)
              ) AS last_activity,
              (SELECT count(*) FROM dokan_customers WHERE user_id = u.id)::int AS customers,
              (SELECT count(*) FROM dokan_ledger WHERE user_id = u.id)::int AS ledger_entries,
              (SELECT count(*) FROM dokan_wallet_tx WHERE user_id = u.id)::int AS tx_entries
         FROM dokan_users u
        WHERE $1 = ''
           OR u.shop_name ILIKE '%' || $1 || '%'
           OR u.owner_name ILIKE '%' || $1 || '%'
           OR u.mobile LIKE '%' || $1 || '%'
        ORDER BY u.created_at DESC
        LIMIT 200`,
      [search]
    );

    return Response.json({
      ok: true,
      admin: true,
      configured: true,
      stats: stats.rows[0],
      users: users.rows,
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req) {
  try {
    const b = await req.json();

    if (b.action === "login") {
      if (!process.env.ADMIN_PASSWORD)
        return Response.json(
          { ok: false, error: "অ্যাডমিন প্যানেল এখনো চালু হয়নি (ADMIN_PASSWORD সেট করা নেই)" },
          { status: 503 }
        );
      const ip = clientIp(req);
      const rec = attempts.get(ip);
      if (rec && rec.until > Date.now())
        return Response.json(
          { ok: false, error: "অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" },
          { status: 429 }
        );
      if (!passwordMatches(b.password)) {
        const count = (rec && rec.until > Date.now() - LOCK_MS ? rec.count : 0) + 1;
        attempts.set(ip, {
          count,
          until: count >= MAX_FAILS ? Date.now() + LOCK_MS : Date.now(),
        });
        await sleep(1000);
        return Response.json({ ok: false, error: "পাসওয়ার্ড ভুল" }, { status: 401 });
      }
      attempts.delete(ip);
      setAdminSession();
      return Response.json({ ok: true });
    }

    if (b.action === "logout") {
      clearAdminSession();
      return Response.json({ ok: true });
    }

    // Everything below needs an admin session.
    requireAdmin();

    if (b.action === "set_disabled") {
      const id = Number(b.user_id);
      if (!id) return Response.json({ ok: false, error: "ভুল অনুরোধ" }, { status: 400 });
      const r = await q(
        "UPDATE dokan_users SET disabled=$2 WHERE id=$1 RETURNING id, disabled",
        [id, !!b.disabled]
      );
      if (!r.rows.length)
        return Response.json({ ok: false, error: "ইউজার পাওয়া যায়নি" }, { status: 404 });
      return Response.json({ ok: true, user: r.rows[0] });
    }

    if (b.action === "reset_password") {
      const id = Number(b.user_id);
      if (!id) return Response.json({ ok: false, error: "ভুল অনুরোধ" }, { status: 400 });
      let password = String(b.new_password || "");
      let generated = false;
      if (!password) {
        // Temporary password, shown to the admin once to pass to the user.
        const chars = "abcdefghjkmnpqrstuvwxyz23456789";
        password = Array.from({ length: 10 }, () => chars[crypto.randomInt(chars.length)]).join("");
        generated = true;
      } else if (password.length < 6) {
        return Response.json(
          { ok: false, error: "নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে" },
          { status: 400 }
        );
      }
      const r = await q(
        `UPDATE dokan_users
            SET pass_hash=$2, session_version=session_version+1
          WHERE id=$1 RETURNING id`,
        [id, hashPassword(password)]
      );
      if (!r.rows.length)
        return Response.json({ ok: false, error: "ইউজার পাওয়া যায়নি" }, { status: 404 });
      // Old password and all old sessions stop working immediately.
      return Response.json(
        generated ? { ok: true, temp_password: password } : { ok: true }
      );
    }

    return Response.json({ ok: false, error: "ভুল অনুরোধ" }, { status: 400 });
  } catch (e) {
    return fail(e);
  }
}
