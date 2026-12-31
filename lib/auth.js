import crypto from "crypto";
import { cookies } from "next/headers";
import { q } from "./db";

const SECRET =
  process.env.SESSION_SECRET ||
  (process.env.DATABASE_URL
    ? crypto.createHash("sha256").update(process.env.DATABASE_URL + ":dokan-hisab").digest("hex")
    : "dev-only-change-me");

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(password, salt, 64);
  const orig = Buffer.from(hash, "hex");
  return calc.length === orig.length && crypto.timingSafeEqual(calc, orig);
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function setSession(user) {
  const token = sign({
    uid: user.id,
    shop: user.shop_name,
    sv: user.session_version || 0,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 90,
  });
  cookies().set("dokan_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "1",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
}

export function clearSession() {
  cookies().set("dokan_session", "", { httpOnly: true, path: "/", maxAge: 0 });
}

export function currentUser() {
  const token = cookies().get("dokan_session")?.value;
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expect = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  if (sig !== expect) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!payload.uid || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const u = currentUser();
  if (!u) {
    const e = new Error("লগইন করা নেই");
    e.status = 401;
    throw e;
  }
  // Disabled (or deleted) accounts lose access immediately, even with an
  // old session cookie.
  const r = await q("SELECT disabled, session_version FROM dokan_users WHERE id=$1", [u.uid]);
  if (!r.rows.length || (u.sv || 0) !== (r.rows[0].session_version || 0)) {
    // Password reset bumps session_version, so old cookies stop working.
    const e = new Error("লগইন করা নেই");
    e.status = 401;
    throw e;
  }
  if (r.rows[0].disabled) {
    const e = new Error("আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে। প্রয়োজনে যোগাযোগ করুন।");
    e.status = 403;
    throw e;
  }
  return u;
}

// ---- Admin (single password from ADMIN_PASSWORD env) ----

export function setAdminSession() {
  const token = sign({ admin: true, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 });
  cookies().set("dokan_admin", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "1",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearAdminSession() {
  cookies().set("dokan_admin", "", { httpOnly: true, path: "/", maxAge: 0 });
}

export function isAdmin() {
  if (!process.env.ADMIN_PASSWORD) return false;
  const token = cookies().get("dokan_admin")?.value;
  if (!token) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  const expect = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    return payload.admin === true && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function requireAdmin() {
  if (!isAdmin()) {
    const e = new Error("অ্যাডমিন লগইন করা নেই");
    e.status = 401;
    throw e;
  }
}

export function fail(e) {
  if (!e.status) console.error("API error:", e.message);
  const status = e.status || 500;
  return Response.json(
    { ok: false, error: e.status ? e.message : "সার্ভারে সমস্যা হয়েছে" },
    { status }
  );
}
