import crypto from "crypto";
import { cookies } from "next/headers";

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

export function requireUser() {
  const u = currentUser();
  if (!u) {
    const e = new Error("unauthorized");
    e.status = 401;
    throw e;
  }
  return u;
}

export function fail(e) {
  if (!e.status) console.error("API error:", e.message);
  const status = e.status || 500;
  return Response.json(
    { ok: false, error: status === 401 ? "লগইন করা নেই" : "সার্ভারে সমস্যা হয়েছে" },
    { status }
  );
}
