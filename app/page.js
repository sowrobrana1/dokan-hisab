"use client";
import { useEffect, useState, useCallback } from "react";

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

export default function Page() {
  const [user, setUser] = useState(undefined);
  const [tab, setTab] = useState("home");

  useEffect(() => {
    api("/api/auth").then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="empty" style={{ paddingTop: 80 }}>লোড হচ্ছে…</div>;
  if (!user) return <Auth onDone={setUser} />;

  return (
    <>
      <header className="top">
        <button onClick={async () => { await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) }); setUser(null); }}>
          লগআউট
        </button>
        <h1>🏪 দোকান হিসাব</h1>
        <div className="shop">{user.shop}</div>
      </header>
      <div className="wrap">
        {tab === "home" && <Home go={setTab} />}
        {tab === "baki" && <Customers />}
        {tab === "cash" && <Cash />}
        {tab === "stock" && <Stock />}
        {tab === "supplier" && <Suppliers />}
      </div>
      <nav className="tabs">
        {[
          ["home", "🏠", "হোম"],
          ["baki", "📒", "বাকির খাতা"],
          ["cash", "💰", "বিক্রি-খরচ"],
          ["stock", "📦", "স্টক"],
          ["supplier", "🤝", "মহাজন"],
        ].map(([k, ic, lbl]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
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
  return (
    <>
      <div className="grid">
        <div className="card"><div className="lbl">আজকের বিক্রি</div><div className="val green">{bn(d.sale_today)}</div></div>
        <div className="card"><div className="lbl">আজকের খরচ</div><div className="val red">{bn(d.expense_today)}</div></div>
        <div className="card"><div className="lbl">আজ বাকি দিলাম</div><div className="val amber">{bn(d.baki_today)}</div></div>
        <div className="card"><div className="lbl">আজ জমা পেলাম</div><div className="val green">{bn(d.joma_today)}</div></div>
        <div className="card wide"><div className="lbl">মোট পাওনা (সব খরিদ্দার)</div><div className="val">{bn(d.total_receivable)}</div></div>
        <div className="card"><div className="lbl">এ মাসের বিক্রি</div><div className="val green">{bn(d.sale_month)}</div></div>
        <div className="card"><div className="lbl">মহাজনের দেনা</div><div className="val red">{bn(d.total_payable)}</div></div>
      </div>

      {d.low_stock.length > 0 && (
        <>
          <h2>⚠️ মাল ফুরিয়ে আসছে</h2>
          {d.low_stock.map((p) => (
            <div className="warn" key={p.id}>{p.name} — বাকি মাত্র {num(p.qty)} {p.unit}</div>
          ))}
        </>
      )}

      <h2>🔍 খরিদ্দার খুঁজুন</h2>
      <input placeholder="নাম বা মোবাইল নম্বর লিখুন" value={q} onChange={(e) => search(e.target.value)} />
      {results.map((c) => (
        <div className="item" key={c.id} onClick={() => go("baki")}>
          <div><div className="name">{c.name}</div><div className="sub">{c.mobile}</div></div>
          <div className="amt amber">{bn(c.balance)}</div>
        </div>
      ))}
      <div className="empty">মোট খরিদ্দার {num(d.customers)} জন • পণ্য {num(d.products)}টি</div>
    </>
  );
}

function Customers() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ name: "", mobile: "", address: "" });
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);

  const load = useCallback(async (query = "") => {
    const d = await api("/api/customers?q=" + encodeURIComponent(query));
    setList(d.customers);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (open) return <CustomerLedger id={open} back={() => { setOpen(null); load(q); }} />;

  async function add() {
    setErr("");
    try {
      await api("/api/customers", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", mobile: "", address: "" });
      load(q);
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <h2>📒 বাকির খাতা</h2>
      <input placeholder="🔍 নাম বা মোবাইল দিয়ে খুঁজুন" value={q}
        onChange={(e) => { setQ(e.target.value); load(e.target.value); }} />
      {list.length === 0 && <div className="empty">কোনো খরিদ্দার নেই — নিচে যোগ করুন</div>}
      {list.map((c) => (
        <div className="item" key={c.id} onClick={() => setOpen(c.id)}>
          <div>
            <div className="name">{c.name}</div>
            <div className="sub">{c.mobile || c.address || ""}</div>
          </div>
          <div className={"amt " + (c.balance > 0 ? "amber" : "green")}>{bn(c.balance)}</div>
        </div>
      ))}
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
  const load = useCallback(async () => setD(await api("/api/ledger?customer_id=" + id)), [id]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <div className="empty">লোড হচ্ছে…</div>;

  async function add(kind) {
    setErr("");
    try {
      await api("/api/ledger", { method: "POST", body: JSON.stringify({ customer_id: id, kind, amount, note }) });
      setAmount(""); setNote(""); load();
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <button className="small-btn" onClick={back}>← ফিরে যান</button>
      <h2>{d.customer.name}</h2>
      <div className="card wide" style={{ marginBottom: 12 }}>
        <div className="lbl">মোট পাওনা</div>
        <div className="val amber">{bn(d.balance)}</div>
        {d.customer.mobile && (
          <div style={{ marginTop: 8 }}>
            <a className="call small-btn" href={"tel:" + d.customer.mobile}>📞 ফোন করুন {d.customer.mobile}</a>
          </div>
        )}
      </div>
      {err && <div className="err">{err}</div>}
      <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <input placeholder="বিবরণ (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        <button className="btn red-bg" onClick={() => add("baki")}>বাকি দিলাম</button>
        <button className="btn" onClick={() => add("joma")}>জমা পেলাম</button>
      </div>
      <h2>হিসাবের খাতা</h2>
      {d.entries.length === 0 && <div className="empty">এখনো কোনো হিসাব নেই</div>}
      {d.entries.map((e) => (
        <div className="item" key={e.id} style={{ cursor: "default" }}>
          <div>
            <div className="name">{e.kind === "baki" ? "বাকি দিলাম" : "জমা পেলাম"}</div>
            <div className="sub">{String(e.entry_date).slice(0, 10)} {e.note}</div>
          </div>
          <div className={"amt " + (e.kind === "baki" ? "red" : "green")}>
            {e.kind === "baki" ? "+" : "−"}{bn(e.amount)}
          </div>
          <button className="del" onClick={async () => { if (confirm("এই হিসাব মুছে ফেলবেন?")) { await api("/api/ledger?id=" + e.id, { method: "DELETE" }); load(); } }}>✕</button>
        </div>
      ))}
    </>
  );
}

function Cash() {
  const [d, setD] = useState(null);
  const [month, setMonth] = useState(new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 7));
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async (m) => setD(await api("/api/cash?month=" + m)), []);
  useEffect(() => { load(month); }, [load, month]);

  async function add(kind) {
    setErr("");
    try {
      await api("/api/cash", { method: "POST", body: JSON.stringify({ kind, amount, note }) });
      setAmount(""); setNote(""); load(month);
    } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <h2>💰 বিক্রি-খরচ</h2>
      {err && <div className="err">{err}</div>}
      <input placeholder="টাকার পরিমাণ" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <input placeholder="বিবরণ (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        <button className="btn" onClick={() => add("sale")}>বিক্রি যোগ করুন</button>
        <button className="btn red-bg" onClick={() => add("expense")}>খরচ যোগ করুন</button>
      </div>
      <h2>মাসের হিসাব</h2>
      <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      {d && (
        <>
          <div className="grid">
            <div className="card"><div className="lbl">মোট বিক্রি</div><div className="val green">{bn(d.sale)}</div></div>
            <div className="card"><div className="lbl">মোট খরচ</div><div className="val red">{bn(d.expense)}</div></div>
            <div className="card wide"><div className="lbl">বিক্রি − খরচ</div><div className="val">{bn(d.sale - d.expense)}</div></div>
          </div>
          {d.entries.length === 0 && <div className="empty">এই মাসে কোনো হিসাব নেই</div>}
          {d.entries.map((e) => (
            <div className="item" key={e.id} style={{ cursor: "default" }}>
              <div>
                <div className="name">{e.kind === "sale" ? "বিক্রি" : "খরচ"}</div>
                <div className="sub">{String(e.entry_date).slice(0, 10)} {e.note}</div>
              </div>
              <div className={"amt " + (e.kind === "sale" ? "green" : "red")}>{bn(e.amount)}</div>
              <button className="del" onClick={async () => { if (confirm("মুছে ফেলবেন?")) { await api("/api/cash?id=" + e.id, { method: "DELETE" }); load(month); } }}>✕</button>
            </div>
          ))}
        </>
      )}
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

function Suppliers() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: "", mobile: "" });
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => {
    const d = await api("/api/suppliers");
    setList(d.suppliers);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (open) return <SupplierLedger id={open} back={() => { setOpen(null); load(); }} />;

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
        <div className="item" key={s.id} onClick={() => setOpen(s.id)}>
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
