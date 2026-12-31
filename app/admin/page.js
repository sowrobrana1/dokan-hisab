"use client";
import { useEffect, useState, useCallback } from "react";

const num = (n) => Number(n || 0).toLocaleString("bn-BD");
const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleString("bn-BD", {
        timeZone: "Asia/Dhaka",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

async function api(path, opts) {
  const r = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.ok === false) throw new Error(d.error || "সমস্যা হয়েছে");
  return d;
}

export default function AdminPage() {
  const [state, setState] = useState(undefined); // undefined=loading
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async (q = "") => {
    const d = await api("/api/admin" + (q ? "?q=" + encodeURIComponent(q) : ""));
    setState(d);
    return d;
  }, []);

  useEffect(() => {
    load().catch(() => setState({ admin: false, configured: true }));
  }, [load]);

  async function login() {
    setErr(""); setBusy(true);
    try {
      await api("/api/admin", {
        method: "POST",
        body: JSON.stringify({ action: "login", password }),
      });
      setPassword("");
      await load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  async function logout() {
    await api("/api/admin", {
      method: "POST",
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => {});
    setState({ admin: false, configured: true });
  }

  if (state === undefined)
    return <div className="empty" style={{ paddingTop: 80 }}>লোড হচ্ছে…</div>;

  if (!state.configured)
    return (
      <div className="auth">
        <div className="logo">🔐 অ্যাডমিন</div>
        <div className="tag">অ্যাডমিন প্যানেল এখনো চালু হয়নি।</div>
        <div className="warn">
          Vercel project-এর Environment Variables-এ <b>ADMIN_PASSWORD</b> নামে
          নিজের ঠিক করা একটি পাসওয়ার্ড সেট করে redeploy করলেই প্যানেল চালু হবে।
        </div>
      </div>
    );

  if (!state.admin)
    return (
      <div className="auth">
        <div className="logo">🔐 অ্যাডমিন</div>
        <div className="tag">দোকান হিসাব — শুধু অ্যাডমিনের জন্য</div>
        {err && <div className="err">{err}</div>}
        <input
          placeholder="অ্যাডমিন পাসওয়ার্ড"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && login()}
        />
        <button className="btn" disabled={busy || !password} onClick={login}>
          {busy ? "অপেক্ষা করুন…" : "লগইন করুন"}
        </button>
      </div>
    );

  const s = state.stats || {};
  const users = state.users || [];

  return (
    <>
      <header className="top">
        <button onClick={logout}>লগআউট</button>
        <h1>🔐 অ্যাডমিন প্যানেল</h1>
        <div className="shop">দোকান হিসাব</div>
      </header>
      <div className="wrap" style={{ paddingBottom: 30 }}>
        <div className="grid">
          <div className="card"><div className="lbl">মোট ইউজার</div><div className="val">{num(s.total_users)}</div></div>
          <div className="card"><div className="lbl">বন্ধ অ্যাকাউন্ট</div><div className="val red">{num(s.disabled_users)}</div></div>
          <div className="card"><div className="lbl">আজ নতুন রেজিস্টার</div><div className="val green">{num(s.new_today)}</div></div>
          <div className="card"><div className="lbl">এই সপ্তাহে নতুন</div><div className="val green">{num(s.new_week)}</div></div>
          <div className="card"><div className="lbl">মোট কাস্টমার</div><div className="val">{num(s.total_customers)}</div></div>
          <div className="card"><div className="lbl">মোট বাকি/জমা এন্ট্রি</div><div className="val">{num(s.total_ledger)}</div></div>
          <div className="card"><div className="lbl">মোট লেনদেন এন্ট্রি</div><div className="val">{num(s.total_tx)}</div></div>
          <div className="card"><div className="lbl">স্টক পণ্য / মহাজন</div><div className="val">{num(s.total_products)} / {num(s.total_suppliers)}</div></div>
        </div>

        <h2>ইউজার তালিকা ({num(users.length)})</h2>
        <input
          placeholder="দোকান / নাম / মোবাইল দিয়ে খুঁজুন"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            load(e.target.value).catch(() => {});
          }}
        />
        {users.length === 0 && <div className="empty">কোনো ইউজার পাওয়া যায়নি</div>}
        {users.map((u) => (
          <AdminUser key={u.id} u={u} reload={() => load(search)} />
        ))}
      </div>
    </>
  );
}

function AdminUser({ u, reload }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [tempPass, setTempPass] = useState("");
  const [msg, setMsg] = useState("");

  async function act(body) {
    setErr(""); setBusy(true);
    try {
      const d = await api("/api/admin", { method: "POST", body: JSON.stringify(body) });
      await reload();
      setBusy(false);
      return d;
    } catch (e) { setErr(e.message); }
    setBusy(false);
    return null;
  }

  async function resetPassword() {
    setMsg(""); setTempPass("");
    const d = await act({
      action: "reset_password",
      user_id: u.id,
      new_password: newPass.trim(),
    });
    if (!d) return;
    setNewPass("");
    setResetting(false);
    if (d.temp_password) setTempPass(d.temp_password);
    else setMsg("✅ পাসওয়ার্ড বদলে গেছে। ইউজারকে নতুন পাসওয়ার্ডটা জানিয়ে দিন।");
  }

  return (
    <div className="card" style={{ marginBottom: 10, opacity: u.disabled ? 0.75 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div style={{ fontWeight: 700 }}>{u.shop_name}</div>
          <div className="sub" style={{ fontSize: 13, color: "#5b7a6a" }}>
            {u.owner_name ? u.owner_name + " • " : ""}
            <a className="call" href={"tel:" + u.mobile}>{u.mobile}</a>
          </div>
        </div>
        {u.disabled && (
          <span style={{ background: "#fef2f2", color: "#b91c1c", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 700, height: "fit-content" }}>
            বন্ধ
          </span>
        )}
      </div>
      <div style={{ fontSize: 13, color: "#5b7a6a", marginTop: 6, lineHeight: 1.7 }}>
        রেজিস্টার: {fmtDate(u.created_at)}<br />
        শেষ activity: {fmtDate(u.last_activity)}<br />
        কাস্টমার {num(u.customers)} • বাকি এন্ট্রি {num(u.ledger_entries)} • লেনদেন {num(u.tx_entries)}
      </div>
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      <div className="row" style={{ marginTop: 10 }}>
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() => act({ action: "set_disabled", user_id: u.id, disabled: !u.disabled })}
        >
          {u.disabled ? "✅ চালু করুন" : "⛔ বন্ধ করুন"}
        </button>
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() => { setResetting(!resetting); setErr(""); setMsg(""); }}
        >
          🔑 পাসওয়ার্ড বদলান
        </button>
      </div>
      {resetting && (
        <div style={{ marginTop: 10 }}>
          <div className="warn">
            ইউজার পাসওয়ার্ড ভুলে গেলে এখান থেকে নতুন পাসওয়ার্ড বসিয়ে দিন।
            পুরনো পাসওয়ার্ড আর চলবে না, ইউজারকে আবার লগইন করতে হবে।
            ঘর খালি রেখে বদলালে সিস্টেম একটা অস্থায়ী পাসওয়ার্ড বানিয়ে একবার দেখাবে।
          </div>
          <input
            placeholder="নতুন পাসওয়ার্ড (খালি রাখলে অস্থায়ী পাসওয়ার্ড হবে)"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
          />
          <button className="btn" disabled={busy} onClick={resetPassword}>
            {busy ? "অপেক্ষা করুন…" : "নিশ্চিত — পাসওয়ার্ড বদলে দিন"}
          </button>
        </div>
      )}
      {tempPass && (
        <div style={{ marginTop: 10 }}>
          <div className="warn">
            ✅ অস্থায়ী পাসওয়ার্ড তৈরি। এটা এখনই ইউজারকে জানিয়ে দিন —
            পরে আর দেখা যাবে না।
          </div>
          <input readOnly value={tempPass} onFocus={(e) => e.target.select()} />
          <button
            className="btn ghost"
            onClick={() => navigator.clipboard?.writeText(tempPass)}
          >
            কপি করুন
          </button>
        </div>
      )}
      {msg && <div style={{ marginTop: 10, color: "#15803d", fontSize: 14 }}>{msg}</div>}
    </div>
  );
}
