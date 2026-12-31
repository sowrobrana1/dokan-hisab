"use client";
import { useEffect, useState, useCallback, useRef } from "react";

const bn = (n) => "৳" + Number(n || 0).toLocaleString("bn-BD", { maximumFractionDigits: 2 });
const num = (n) => Number(n || 0).toLocaleString("bn-BD", { maximumFractionDigits: 2 });

async function api(path, opts) {
  const r = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.ok === false) throw new Error(d.error || "সমস্যা হয়েছে");
  return d;
}

const TABS = ["home", "wallet", "tx", "baki", "stock", "supplier", "report"];

// নেভিগেশন history-তে রাখা হয় যাতে ফোনের Back বাটনে আগের স্ক্রিনে ফেরা যায়,
// সরাসরি সাইট থেকে বের না করে দেয়। URL hash: #home, #baki, #baki/<id>, #supplier/<id>
function parseHash() {
  if (typeof window === "undefined") return { tab: "home" };
  const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const tab = TABS.includes(parts[0]) ? parts[0] : "home";
  const id = parts[1] && /^\d+$/.test(parts[1]) ? Number(parts[1]) : null;
  if (tab === "baki" && id) return { tab, customerId: id };
  if (tab === "supplier" && id) return { tab, supplierId: id };
  return { tab };
}
function hashFor(nav) {
  if (nav.tab === "baki" && nav.customerId) return "#baki/" + nav.customerId;
  if (nav.tab === "supplier" && nav.supplierId) return "#supplier/" + nav.supplierId;
  return "#" + nav.tab;
}
const sameNav = (a, b) =>
  a.tab === b.tab && (a.customerId || null) === (b.customerId || null) &&
  (a.supplierId || null) === (b.supplierId || null);

export default function Page() {
  const [user, setUser] = useState(undefined);
  const [nav, setNav] = useState({ tab: "home" });
  const navRef = useRef(nav);
  navRef.current = nav;
  const depthRef = useRef(0); // এই সেশনে কত ধাপ ভেতরে ঢুকেছি (Back নিরাপদ কিনা বুঝতে)
  const tab = nav.tab;

  useEffect(() => {
    api("/api/auth").then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  // প্রথম লোডে hash থেকে স্ক্রিন ঠিক করা + Back/Forward (popstate) শোনা
  // Next.js-এর নিজের history state মুছে ফেলা যাবে না — মুছলে Back-এ পুরো পেজ রিলোড হয়,
  // তাই সবসময় আগের state-এর সাথে merge করে লেখা হয়।
  useEffect(() => {
    const initial = parseHash();
    setNav(initial);
    window.history.replaceState(
      { ...(window.history.state || {}), dokanNav: initial, depth: 0 }, "", hashFor(initial));
    const onPop = (e) => {
      depthRef.current = (e.state && e.state.depth) || 0;
      const next = (e.state && e.state.dokanNav) || parseHash();
      navRef.current = next;
      setNav(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((next, replace = false) => {
    if (sameNav(navRef.current, next) && !replace) return;
    const merged = { ...(window.history.state || {}), dokanNav: next };
    if (replace) {
      window.history.replaceState({ ...merged, depth: depthRef.current }, "", hashFor(next));
    } else {
      depthRef.current += 1;
      window.history.pushState({ ...merged, depth: depthRef.current }, "", hashFor(next));
    }
    navRef.current = next;
    setNav(next);
    window.scrollTo(0, 0);
  }, []);

  // "ফিরে যান" বাটন: history থাকলে আসল Back, না থাকলে (সরাসরি লিংকে ঢুকলে) তালিকায় ফেরত
  const goBack = useCallback((fallbackTab) => {
    if (depthRef.current > 0) window.history.back();
    else navigate({ tab: fallbackTab }, true);
  }, [navigate]);

  const go = useCallback((t) => navigate({ tab: t }), [navigate]);

  if (user === undefined) return <div className="empty" style={{ paddingTop: 80 }}>লোড হচ্ছে…</div>;
  if (!user) return <Auth onDone={setUser} />;

  return (
    <>
      <header className="top">
        <button onClick={async () => { await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) }); navigate({ tab: "home" }, true); setUser(null); }}>
          লগআউট
        </button>
        <h1>🏪 দোকান হিসাব</h1>
        <div className="shop">{user.shop}</div>
      </header>
      <div className="wrap">
        {tab === "home" && <Home go={go} />}
        {tab === "wallet" && <Wallets />}
        {tab === "tx" && <Transactions />}
        {tab === "baki" && (
          <Customers
            openId={nav.customerId || null}
            onOpen={(id) => navigate({ tab: "baki", customerId: id })}
            onBack={() => goBack("baki")}
          />
        )}
        {tab === "stock" && <Stock />}
        {tab === "supplier" && (
          <Suppliers
            openId={nav.supplierId || null}
            onOpen={(id) => navigate({ tab: "supplier", supplierId: id })}
            onBack={() => goBack("supplier")}
          />
        )}
        {tab === "report" && <Report />}
      </div>
      <nav className="tabs">
        {[
          ["home", "🏠", "হোম"],
          ["wallet", "👛", "ওয়ালেট"],
          ["tx", "↔️", "লেনদেন"],
          ["baki", "📒", "বাকি"],
          ["stock", "📦", "স্টক"],
          ["supplier", "🤝", "মহাজন"],
          ["report", "📊", "রিপোর্ট"],
        ].map(([k, ic, lbl]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)}>
            <span className="ic">{ic}</span>{lbl}
          </button>
        ))}
      </nav>
    </>
  );
}

function Auth({ onDone }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ shop_name: "", owner_name: "", mobile: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit() {
    setErr(""); setBusy(true);
    try {
      const d = await api("/api/auth", {
        method: "POST",
        body: JSON.stringify({ action: mode, ...form }),
      });
      onDone(d.user);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  return (
    <div className="auth">
      <div className="logo">🏪 দোকান হিসাব</div>
      <div className="tag">বাকির খাতা • বিক্রি-খরচ • স্টক — সম্পূর্ণ ফ্রি</div>
      {err && <div className="err">{err}</div>}
      {mode === "register" && (
        <>
          <input placeholder="দোকানের নাম *" value={form.shop_name} onChange={set("shop_name")} />
          <input placeholder="আপনার নাম" value={form.owner_name} onChange={set("owner_name")} />
        </>
      )}
      <input placeholder="মোবাইল নম্বর (01XXXXXXXXX)" inputMode="tel" value={form.mobile} onChange={set("mobile")} />
      <input placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" type="password" value={form.password} onChange={set("password")} />
      <button className="btn" disabled={busy} onClick={submit}>
        {busy ? "অপেক্ষা করুন…" : mode === "register" ? "অ্যাকাউন্ট খুলুন" : "লগইন করুন"}
      </button>
      <div className="center">
        {mode === "login" ? (
          <>নতুন দোকান? <span className="link" onClick={() => setMode("register")}>অ্যাকাউন্ট খুলুন</span></>
        ) : (
          <>আগেই অ্যাকাউন্ট আছে? <span className="link" onClick={() => setMode("login")}>লগইন করুন</span></>
        )}
      </div>
    </div>
  );
}

function Home({ go }) {
  const [d, setD] = useState(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  useEffect(() => { api("/api/dashboard").then(setD).catch(() => {}); }, []);

  async function search(v) {
    setQ(v);
    if (!v.trim()) { setResults([]); return; }
    const r = await api("/api/customers?q=" + encodeURIComponent(v)).catch(() => ({ customers: [] }));
    setResults(r.customers.slice(0, 6));
  }

  if (!d) return <div className="empty">লোড হচ্ছে…</div>;
  const incomeToday = d.income_today || d.sale_today;
  const expenseToday = d.expense_tx_today || d.expense_today;
  return (
    <>
      <div className="balance-card">
        <div className="lbl">মোট ব্যালেন্স (সব ওয়ালেট)</div>
        <div className="big">{bn(d.wallet_total)}</div>
        <div className="row" style={{ marginTop: 12 }}>
          <div className="mini"><div className="lbl">আজকের আয়</div><div className="val">{bn(incomeToday)}</div></div>
          <div className="mini"><div className="lbl">আজকের ব্যয়</div><div className="val">{bn(expenseToday)}</div></div>
          <div className="mini"><div className="lbl">নেট</div><div className="val">{bn(incomeToday - expenseToday)}</div></div>
        </div>
      </div>

      <div className="quick">
        <button onClick={() => go("tx")}><span>➕</span>আয়</button>
        <button onClick={() => go("tx")}><span>➖</span>ব্যয়</button>
        <button onClick={() => go("wallet")}><span>↔️</span>ট্রান্সফার</button>
        <button onClick={() => go("baki")}><span>📒</span>বাকি</button>
      </div>

      <h2>সর্বশেষ লেনদেন</h2>
      {(!d.recent_tx || d.recent_tx.length === 0) && <div className="empty">এখনো কোনো লেনদেন নেই</div>}
      {(d.recent_tx || []).map((e) => (
        <div className="item" key={e.id} style={{ cursor: "default" }}>
          <div>
            <div className="name">{e.note || e.category || (e.kind === "income" ? "আয়" : e.kind === "expense" ? "ব্যয়" : "ট্রান্সফার")}</div>
            <div className="sub">{e.wallet_name} • {String(e.entry_date).slice(0, 10)}</div>
          </div>
          <div className={"amt " + (e.kind === "income" || e.kind === "transfer_in" ? "green" : "red")}>
            {e.kind === "income" || e.kind === "transfer_in" ? "+" : "−"}{bn(e.amount)}
          </div>
        </div>
      ))}

      <h2>ধার-প্রাপ্য</h2>
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        <div className="card"><div className="lbl">বাকি পাওনা</div><div className="val green" style={{ fontSize: 17 }}>{bn(d.total_receivable)}</div></div>
        <div className="card"><div className="lbl">মহাজন দেনা</div><div className="val red" style={{ fontSize: 17 }}>{bn(d.total_payable)}</div></div>
        <div className="card"><div className="lbl">নেট</div><div className="val" style={{ fontSize: 17 }}>{bn(d.total_receivable - d.total_payable)}</div></div>
      </div>
      <div className="grid">
        <div className="card"><div className="lbl">আজ বাকি দিলাম</div><div className="val amber">{bn(d.baki_today)}</div></div>
        <div className="card"><div className="lbl">আজ জমা পেলাম</div><div className="val green">{bn(d.joma_today)}</div></div>
      </div>

      {d.low_stock.length > 0 && (
        <>
          <h2>⚠️ মাল ফুরিয়ে আসছে</h2>
          {d.low_stock.map((p) => (
            <div className="warn" key={p.id} onClick={() => go("stock")}>{p.name} — বাকি মাত্র {num(p.qty)} {p.unit}</div>
          ))}
        </>
      )}

      <h2>🔍 খরিদ্দার খুঁজুন</h2>
      <input placeholder="নাম বা মোবাইল নম্বর লিখুন" value={q} onChange={(e) => search(e.target.value)} />
      {results.map((c) => (
        <div className="item" key={c.id} onClick={() => go("baki")}>
          <div><div className="name">{c.muted ? "🔇 " : ""}{c.name}</div><div className="sub">{c.mobile}</div></div>
          <div className="amt amber">{bn(c.balance)}</div>
        </div>
      ))}
      <div className="empty">মোট খরিদ্দার {num(d.customers)} জন • পণ্য {num(d.products)}টি</div>
    </>
  );
}

function Customers({ openId, onOpen, onBack }) {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ name: "", mobile: "", address: "" });
  const [err, setErr] = useState("");

  const load = useCallback(async (query = "") => {
    const d = await api("/api/customers?q=" + encodeURIComponent(query));
    setList(d.customers);
  }, []);
  // তালিকায় ফিরলেই (Back বাটনসহ) নতুন ব্যালেন্স/মিউট অবস্থা দেখাতে reload
  useEffect(() => { if (!openId) load(q); }, [load, openId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (openId) return <CustomerLedger id={openId} back={onBack} />;

  async function add() {
    setErr("");
    try {
      await api("/api/customers", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", mobile: "", address: "" });
      load(q);
    } catch (e) { setErr(e.message); }
  }

  const active = list.filter((c) => !c.muted);
  const muted = list.filter((c) => c.muted);
  const row = (c) => (
    <div className="item" key={c.id} onClick={() => onOpen(c.id)} style={c.muted ? { opacity: 0.55 } : undefined}>
      <div>
        <div className="name">{c.muted ? "🔇 " : ""}{c.name}</div>
        <div className="sub">{c.mobile || c.address || ""}</div>
      </div>
      <div className={"amt " + (c.balance > 0 ? "amber" : "green")}>{bn(c.balance)}</div>
    </div>
  );

  return (
    <>
      <h2>📒 বাকির খাতা</h2>
      <input placeholder="🔍 নাম বা মোবাইল দিয়ে খুঁজুন" value={q}
        onChange={(e) => { setQ(e.target.value); load(e.target.value); }} />
      {active.length === 0 && <div className="empty">কোনো খরিদ্দার নেই — নিচে যোগ করুন</div>}
      {active.map(row)}
      {muted.length > 0 && (
        <>
          <h2>🔇 মিউট করা খরিদ্দার ({num(muted.length)})</h2>
          {muted.map(row)}
        </>
      )}
      <h2>➕ নতুন খরিদ্দার</h2>
      {err && <div className="err">{err}</div>}
      <input placeholder="খরিদ্দারের নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input placeholder="মোবাইল নম্বর" inputMode="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
      <input placeholder="ঠিকানা" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <button className="btn" onClick={add}>খরিদ্দার যোগ করুন</button>
    </>
  );
}

function CustomerLedger({ id, back }) {
  const [d, setD] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState(null); // {id,kind,amount,note,entry_date}
  const load = useCallback(async () => setD(await api("/api/ledger?customer_id=" + id)), [id]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <div className="empty">লোড হচ্ছে…</div>;
  const muted = !!d.customer.muted;

  async function add(kind) {
    setErr("");
    try {
      await api("/api/ledger", { method: "POST", body: JSON.stringify({ customer_id: id, kind, amount, note }) });
      setAmount(""); setNote(""); load();
    } catch (e) { setErr(e.message); }
  }

  async function setMuted(m) {
    setErr("");
    const msg = m
      ? d.customer.name + "-কে মিউট করবেন? হিসাব অক্ষত থাকবে, শুধু মূল তালিকা থেকে সরে মিউট তালিকায় যাবে। পরে আনমিউট করে আবার লেখা যাবে।"
      : d.customer.name + "-কে আনমিউট করবেন? আবার মূল তালিকায় ফিরে আসবে, হিসাব লেখা যাবে।";
    if (!confirm(msg)) return;
    try {
      await api("/api/customers", { method: "POST", body: JSON.stringify({ action: "set_muted", id, muted: m }) });
      load();
    } catch (e) { setErr(e.message); }
  }

  async function removeCustomer() {
    setErr("");
    const warn = d.balance !== 0 ? " তার পাওনা " + bn(d.balance) + " — সেটাও মুছে যাবে।" : "";
    if (!confirm(d.customer.name + "-কে মুছে ফেলবেন?" + warn + " তার সব বাকি/জমা হিসাবও মুছে যাবে, ফেরত আনা যাবে না।")) return;
    try {
      await api("/api/customers?id=" + id, { method: "DELETE" });
      back();
    } catch (e) { setErr(e.message); }
  }

  async function saveEdit() {
    setErr("");
    try {
      await api("/api/ledger", { method: "PATCH", body: JSON.stringify(edit) });
      setEdit(null); load();
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <button className="small-btn" onClick={back}>← ফিরে যান</button>
      <h2>{muted ? "🔇 " : ""}{d.customer.name}</h2>
      <div className="card wide" style={{ marginBottom: 12 }}>
        <div className="lbl">মোট পাওনা</div>
        <div className="val amber">{bn(d.balance)}</div>
        {d.customer.mobile && (
          <div style={{ marginTop: 8 }}>
            <a className="call small-btn" href={"tel:" + d.customer.mobile}>📞 ফোন করুন {d.customer.mobile}</a>
          </div>
        )}
        <div style={{ marginTop: 10 }}>
          {muted
            ? <button className="btn" onClick={() => setMuted(false)}>🔊 আনমিউট করুন</button>
            : <button className="btn ghost" onClick={() => setMuted(true)}>🔇 মিউট করুন</button>}
        </div>
      </div>
      {err && <div className="err">{err}</div>}
      {muted ? (
        <div className="warn">🔇 এই খরিদ্দার মিউট করা আছে। নতুন হিসাব লিখতে আগে আনমিউট করুন। পুরনো হিসাব নিচে অক্ষত আছে।</div>
      ) : (
        <>
          <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <input placeholder="বিবরণ (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="row">
            <button className="btn red-bg" onClick={() => add("baki")}>বাকি দিলাম</button>
            <button className="btn" onClick={() => add("joma")}>জমা পেলাম</button>
          </div>
        </>
      )}
      <h2>হিসাবের খাতা</h2>
      {d.entries.length === 0 && (
        <div className="empty">এখনো কোনো হিসাব নেই। উপরে বাকি/জমা যোগ করলে প্রতিটি হিসাবের পাশে ✏️ এডিট বাটন আসবে।</div>
      )}
      {d.entries.map((e) => edit && edit.id === e.id ? (
        <div className="card wide" key={e.id} style={{ marginBottom: 8 }}>
          <div className="row">
            <select value={edit.kind} onChange={(ev) => setEdit({ ...edit, kind: ev.target.value })}>
              <option value="baki">বাকি দিলাম</option>
              <option value="joma">জমা পেলাম</option>
            </select>
            <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={edit.amount}
              onChange={(ev) => setEdit({ ...edit, amount: ev.target.value })} />
          </div>
          <input type="date" value={edit.entry_date}
            onChange={(ev) => setEdit({ ...edit, entry_date: ev.target.value })} />
          <input placeholder="বিবরণ (ঐচ্ছিক)" value={edit.note}
            onChange={(ev) => setEdit({ ...edit, note: ev.target.value })} />
          <div className="row">
            <button className="btn" onClick={saveEdit}>সেভ করুন</button>
            <button className="btn ghost" onClick={() => setEdit(null)}>বাতিল</button>
          </div>
        </div>
      ) : (
        <div className="item" key={e.id} style={{ cursor: "default" }}>
          <div>
            <div className="name">{e.kind === "baki" ? "বাকি দিলাম" : "জমা পেলাম"}</div>
            <div className="sub">{String(e.entry_date).slice(0, 10)} {e.note}</div>
          </div>
          <div className={"amt " + (e.kind === "baki" ? "red" : "green")}>
            {e.kind === "baki" ? "+" : "−"}{bn(e.amount)}
          </div>
          {!muted && (
            <button className="small-btn edit-btn" aria-label="এই হিসাব এডিট করুন" onClick={() => setEdit({
              id: e.id, kind: e.kind, amount: String(Number(e.amount)),
              note: e.note || "", entry_date: String(e.entry_date).slice(0, 10),
            })}>✏️ এডিট</button>
          )}
          <button className="del" onClick={async () => { if (confirm("এই হিসাব মুছে ফেলবেন?")) { await api("/api/ledger?id=" + e.id, { method: "DELETE" }); load(); } }}>✕</button>
        </div>
      ))}
      <div className="center" style={{ marginTop: 28 }}>
        <span className="link" style={{ color: "#b91c1c", fontSize: 13 }} onClick={removeCustomer}>
          ⋮ এই খরিদ্দারকে মুছে ফেলুন
        </span>
      </div>
    </>
  );
}

function Stock() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ name: "", qty: "", unit: "টি", buy_price: "", sell_price: "", low_at: "5" });
  const [err, setErr] = useState("");
  const load = useCallback(async (query = "") => {
    const d = await api("/api/products?q=" + encodeURIComponent(query));
    setList(d.products);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setErr("");
    try {
      await api("/api/products", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", qty: "", unit: "টি", buy_price: "", sell_price: "", low_at: "5" });
      load(q);
    } catch (e) { setErr(e.message); }
  }
  async function adjust(id, delta) {
    await api("/api/products", { method: "POST", body: JSON.stringify({ action: "adjust", id, delta }) });
    load(q);
  }

  return (
    <>
      <h2>📦 স্টক</h2>
      <input placeholder="🔍 পণ্য খুঁজুন" value={q} onChange={(e) => { setQ(e.target.value); load(e.target.value); }} />
      {list.length === 0 && <div className="empty">কোনো পণ্য নেই — নিচে যোগ করুন</div>}
      {list.map((p) => (
        <div className="item" key={p.id} style={{ cursor: "default" }}>
          <div>
            <div className="name">{p.name} {Number(p.qty) <= Number(p.low_at) && <span className="amber">⚠️</span>}</div>
            <div className="sub">কেনা {bn(p.buy_price)} • বিক্রি {bn(p.sell_price)}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="amt">{num(p.qty)} {p.unit}</div>
            <button className="small-btn" onClick={() => adjust(p.id, -1)}>−১</button>{" "}
            <button className="small-btn" onClick={() => adjust(p.id, 1)}>+১</button>
          </div>
          <button className="del" onClick={async () => { if (confirm("পণ্যটি মুছে ফেলবেন?")) { await api("/api/products?id=" + p.id, { method: "DELETE" }); load(q); } }}>✕</button>
        </div>
      ))}
      <h2>➕ নতুন পণ্য</h2>
      {err && <div className="err">{err}</div>}
      <input placeholder="পণ্যের নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <div className="row">
        <input placeholder="পরিমাণ" inputMode="decimal" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
        <input placeholder="একক (টি/কেজি/লিটার)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
      </div>
      <div className="row">
        <input placeholder="কেনা দাম" inputMode="decimal" value={form.buy_price} onChange={(e) => setForm({ ...form, buy_price: e.target.value })} />
        <input placeholder="বিক্রির দাম" inputMode="decimal" value={form.sell_price} onChange={(e) => setForm({ ...form, sell_price: e.target.value })} />
      </div>
      <input placeholder="কতর নিচে গেলে সতর্কতা" inputMode="decimal" value={form.low_at} onChange={(e) => setForm({ ...form, low_at: e.target.value })} />
      <button className="btn" onClick={add}>পণ্য যোগ করুন</button>
    </>
  );
}

function Suppliers({ openId, onOpen, onBack }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: "", mobile: "" });
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const d = await api("/api/suppliers");
    setList(d.suppliers);
  }, []);
  useEffect(() => { if (!openId) load(); }, [load, openId]);

  if (openId) return <SupplierLedger id={openId} back={onBack} />;

  async function add() {
    setErr("");
    try {
      await api("/api/suppliers", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", mobile: "" }); load();
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <h2>🤝 মহাজনের হিসাব</h2>
      {list.length === 0 && <div className="empty">কোনো মহাজন নেই — নিচে যোগ করুন</div>}
      {list.map((s) => (
        <div className="item" key={s.id} onClick={() => onOpen(s.id)}>
          <div><div className="name">{s.name}</div><div className="sub">{s.mobile}</div></div>
          <div className={"amt " + (s.balance > 0 ? "red" : "green")}>{bn(s.balance)}</div>
        </div>
      ))}
      <h2>➕ নতুন মহাজন</h2>
      {err && <div className="err">{err}</div>}
      <input placeholder="মহাজনের নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input placeholder="মোবাইল নম্বর" inputMode="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
      <button className="btn" onClick={add}>মহাজন যোগ করুন</button>
    </>
  );
}

function SupplierLedger({ id, back }) {
  const [d, setD] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async () => setD(await api("/api/suppliers?supplier_id=" + id)), [id]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <div className="empty">লোড হচ্ছে…</div>;

  async function add(kind) {
    setErr("");
    try {
      await api("/api/suppliers", { method: "POST", body: JSON.stringify({ action: "entry", supplier_id: id, kind, amount, note }) });
      setAmount(""); setNote(""); load();
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <button className="small-btn" onClick={back}>← ফিরে যান</button>
      <h2>{d.supplier.name}</h2>
      <div className="card wide" style={{ marginBottom: 12 }}>
        <div className="lbl">মোট দেনা</div>
        <div className="val red">{bn(d.balance)}</div>
        {d.supplier.mobile && (
          <div style={{ marginTop: 8 }}>
            <a className="call small-btn" href={"tel:" + d.supplier.mobile}>📞 ফোন করুন {d.supplier.mobile}</a>
          </div>
        )}
      </div>
      {err && <div className="err">{err}</div>}
      <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <input placeholder="বিবরণ (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        <button className="btn red-bg" onClick={() => add("due")}>দেনা নিলাম</button>
        <button className="btn" onClick={() => add("pay")}>পরিশোধ করলাম</button>
      </div>
      <h2>হিসাবের খাতা</h2>
      {d.entries.length === 0 && <div className="empty">এখনো কোনো হিসাব নেই</div>}
      {d.entries.map((e) => (
        <div className="item" key={e.id} style={{ cursor: "default" }}>
          <div>
            <div className="name">{e.kind === "due" ? "দেনা নিলাম" : "পরিশোধ করলাম"}</div>
            <div className="sub">{String(e.entry_date).slice(0, 10)} {e.note}</div>
          </div>
          <div className={"amt " + (e.kind === "due" ? "red" : "green")}>{bn(e.amount)}</div>
          <button className="del" onClick={async () => { if (confirm("মুছে ফেলবেন?")) { await api("/api/suppliers?entry_id=" + e.id, { method: "DELETE" }); load(); } }}>✕</button>
        </div>
      ))}
    </>
  );
}

const WALLET_META = {
  cash: ["💵", "ক্যাশ", "#059669"],
  bkash: ["📱", "বিকাশ", "#e2136e"],
  nagad: ["👛", "নগদ", "#f97316"],
  bank: ["🏦", "ব্যাংক", "#2563eb"],
};

function Wallets() {
  const [list, setList] = useState([]);
  const [total, setTotal] = useState(0);
  const [form, setForm] = useState({ name: "", opening_balance: "" });
  const [tr, setTr] = useState({ from_id: "", to_id: "", amount: "" });
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const d = await api("/api/wallets");
    setList(d.wallets); setTotal(d.total);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setErr("");
    try {
      await api("/api/wallets", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", opening_balance: "" }); load();
    } catch (e) { setErr(e.message); }
  }
  async function edit(w) {
    const name = prompt("ওয়ালেটের নাম", w.name);
    if (name === null) return;
    const opening = prompt("শুরুর ব্যালেন্স (টাকা)", w.opening_balance);
    if (opening === null) return;
    await api("/api/wallets", { method: "POST", body: JSON.stringify({ action: "update", id: w.id, name, opening_balance: opening }) });
    load();
  }
  async function transfer() {
    setErr("");
    try {
      await api("/api/wallets", { method: "POST", body: JSON.stringify({ action: "transfer", ...tr }) });
      setTr({ from_id: "", to_id: "", amount: "" }); load();
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <h2>👛 ওয়ালেট</h2>
      {err && <div className="err">{err}</div>}
      {list.map((w) => {
        const meta = WALLET_META[w.kind] || ["👛", w.name, "#059669"];
        return (
          <div className="item" key={w.id} style={{ cursor: "default" }}>
            <div>
              <div className="name">{meta[0]} {w.name}</div>
              <div className="sub" style={{ color: meta[2] }}>{meta[1]}</div>
            </div>
            <div className="amt" style={{ color: meta[2] }}>{bn(w.balance)}</div>
            <button className="small-btn edit-btn" aria-label="ওয়ালেট এডিট করুন" onClick={() => edit(w)}>✏️ এডিট</button>
            <button className="del" onClick={async () => { if (confirm("ওয়ালেট ও এর সব লেনদেন মুছে ফেলবেন?")) { await api("/api/wallets?id=" + w.id, { method: "DELETE" }); load(); } }}>✕</button>
          </div>
        );
      })}
      <div className="item" style={{ cursor: "default" }}>
        <div className="name">মোট</div>
        <div className="amt green">{bn(total)}</div>
      </div>

      <h2>↔️ ট্রান্সফার</h2>
      <div className="row">
        <select value={tr.from_id} onChange={(e) => setTr({ ...tr, from_id: e.target.value })}>
          <option value="">কোন ওয়ালেট থেকে</option>
          {list.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <select value={tr.to_id} onChange={(e) => setTr({ ...tr, to_id: e.target.value })}>
          <option value="">কোন ওয়ালেটে</option>
          {list.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>
      <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={tr.amount} onChange={(e) => setTr({ ...tr, amount: e.target.value })} />
      <button className="btn" onClick={transfer}>ট্রান্সফার করুন</button>

      <h2>➕ নতুন ওয়ালেট</h2>
      <input placeholder="ওয়ালেটের নাম *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input placeholder="শুরুর ব্যালেন্স" inputMode="decimal" value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} />
      <button className="btn ghost" onClick={add}>ওয়ালেট যোগ করুন</button>
    </>
  );
}

function Transactions() {
  const [wallets, setWallets] = useState([]);
  const [d, setD] = useState(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [walletId, setWalletId] = useState("");
  const [date, setDate] = useState("");
  const [form, setForm] = useState({ wallet_id: "", amount: "", category: "", note: "" });
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (kind) p.set("kind", kind);
    if (walletId) p.set("wallet_id", walletId);
    if (date) p.set("date", date);
    setD(await api("/api/transactions?" + p.toString()));
  }, [q, kind, walletId, date]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api("/api/wallets").then((r) => {
      setWallets(r.wallets);
      if (r.wallets.length) setForm((f) => ({ ...f, wallet_id: f.wallet_id || String(r.wallets[0].id) }));
    }).catch(() => {});
  }, []);

  async function add(k) {
    setErr("");
    try {
      await api("/api/transactions", { method: "POST", body: JSON.stringify({ ...form, kind: k }) });
      setForm({ ...form, amount: "", category: "", note: "" }); load();
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <h2>↔️ লেনদেন</h2>
      {err && <div className="err">{err}</div>}
      <select value={form.wallet_id} onChange={(e) => setForm({ ...form, wallet_id: e.target.value })}>
        <option value="">ওয়ালেট বাছুন</option>
        {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
      <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
      <div className="row">
        <input placeholder="খাত (বিক্রি/ভাড়া…)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
        <input placeholder="বিবরণ" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </div>
      <div className="row">
        <button className="btn" onClick={() => add("income")}>➕ আয় যোগ করুন</button>
        <button className="btn red-bg" onClick={() => add("expense")}>➖ ব্যয় যোগ করুন</button>
      </div>

      <h2>সব লেনদেন</h2>
      <input placeholder="🔍 খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row">
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">সব ধরন</option>
          <option value="income">আয়</option>
          <option value="expense">ব্যয়</option>
          <option value="transfer_in">ট্রান্সফার (ঢুকেছে)</option>
          <option value="transfer_out">ট্রান্সফার (বেরিয়েছে)</option>
        </select>
        <select value={walletId} onChange={(e) => setWalletId(e.target.value)}>
          <option value="">সব ওয়ালেট</option>
          {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      {d && (
        <>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
            <div className="card"><div className="lbl">আয়</div><div className="val green" style={{ fontSize: 17 }}>{bn(d.income)}</div></div>
            <div className="card"><div className="lbl">ব্যয়</div><div className="val red" style={{ fontSize: 17 }}>{bn(d.expense)}</div></div>
            <div className="card"><div className="lbl">নেট</div><div className="val" style={{ fontSize: 17 }}>{bn(d.net)}</div></div>
          </div>
          {d.entries.length === 0 && <div className="empty">কোনো লেনদেন নেই</div>}
          {d.entries.map((e) => (
            <div className="item" key={e.id} style={{ cursor: "default" }}>
              <div>
                <div className="name">{e.note || e.category || (e.kind === "income" ? "আয়" : e.kind === "expense" ? "ব্যয়" : "ট্রান্সফার")}</div>
                <div className="sub">{e.wallet_name} • {String(e.entry_date).slice(0, 10)}{e.category ? " • " + e.category : ""}</div>
              </div>
              <div className={"amt " + (e.kind === "income" || e.kind === "transfer_in" ? "green" : "red")}>
                {e.kind === "income" || e.kind === "transfer_in" ? "+" : "−"}{bn(e.amount)}
              </div>
              <button className="del" onClick={async () => { if (confirm("মুছে ফেলবেন?")) { await api("/api/transactions?id=" + e.id, { method: "DELETE" }); load(); } }}>✕</button>
            </div>
          ))}
        </>
      )}
    </>
  );
}

function Report() {
  const dhaka = new Date(Date.now() + 6 * 3600e3);
  const [mode, setMode] = useState("day");
  const [date, setDate] = useState(dhaka.toISOString().slice(0, 10));
  const [month, setMonth] = useState(dhaka.toISOString().slice(0, 7));
  const [d, setD] = useState(null);
  const [wallets, setWallets] = useState([]);
  const [dash, setDash] = useState(null);

  useEffect(() => {
    const p = mode === "day" ? "date=" + date : "month=" + month;
    api("/api/transactions?limit=500&" + p).then(setD).catch(() => {});
  }, [mode, date, month]);
  useEffect(() => {
    api("/api/wallets").then((r) => setWallets(r.wallets)).catch(() => {});
    api("/api/dashboard").then(setDash).catch(() => {});
  }, []);

  return (
    <>
      <h2>📊 রিপোর্ট</h2>
      <div className="row">
        <button className={"btn " + (mode === "day" ? "" : "ghost")} onClick={() => setMode("day")}>দৈনিক</button>
        <button className={"btn " + (mode === "month" ? "" : "ghost")} onClick={() => setMode("month")}>মাসিক</button>
      </div>
      <div style={{ height: 10 }} />
      {mode === "day"
        ? <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        : <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}
      {d && (
        <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
          <div className="card"><div className="lbl">আয়</div><div className="val green" style={{ fontSize: 17 }}>{bn(d.income)}</div></div>
          <div className="card"><div className="lbl">ব্যয়</div><div className="val red" style={{ fontSize: 17 }}>{bn(d.expense)}</div></div>
          <div className="card"><div className="lbl">নেট</div><div className="val" style={{ fontSize: 17 }}>{bn(d.net)}</div></div>
        </div>
      )}
      <h2>ওয়ালেটের অবস্থা</h2>
      {wallets.map((w) => (
        <div className="item" key={w.id} style={{ cursor: "default" }}>
          <div className="name">{w.name}</div>
          <div className="amt green">{bn(w.balance)}</div>
        </div>
      ))}
      {dash && (
        <>
          <h2>বাকি ও দেনা</h2>
          <div className="grid">
            <div className="card"><div className="lbl">মোট বাকি পাওনা</div><div className="val green">{bn(dash.total_receivable)}</div></div>
            <div className="card"><div className="lbl">মহাজন দেনা</div><div className="val red">{bn(dash.total_payable)}</div></div>
          </div>
          {dash.low_stock.length > 0 && (
            <>
              <h2>⚠️ মাল ফুরিয়ে আসছে</h2>
              {dash.low_stock.map((p) => (
                <div className="warn" key={p.id}>{p.name} — বাকি মাত্র {num(p.qty)} {p.unit}</div>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}
