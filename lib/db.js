import { Pool } from "pg";

// Separate tables (dokan_*) in the shared Supabase Postgres project.
// News tables are never touched. Tables auto-create on first use.
let pool;
let ready;

function candidateUrls() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL not set");
  const urls = [url];
  // Direct Supabase host is IPv6-only on newer projects; if it fails,
  // fall back to the transaction pooler in likely regions.
  const m = url.match(/^postgres(?:ql)?:\/\/([^:]+):([^@]+)@db\.([a-z0-9]+)\.supabase\.co(?::\d+)?\/(.+)$/);
  if (m) {
    const [, , pass, ref, rest] = m;
    const db = rest.split("?")[0] || "postgres";
    for (const region of ["ap-south-1", "ap-southeast-1", "eu-central-1", "us-east-1", "ap-northeast-1"]) {
      urls.push(
        `postgresql://postgres.${ref}:${pass}@aws-0-${region}.pooler.supabase.com:6543/${db}?pgbouncer=true&connection_limit=1`
      );
    }
  }
  return urls;
}

function makePool(connectionString) {
  return new Pool({
    connectionString,
    ssl: /127\.0\.0\.1|localhost/.test(connectionString)
      ? false
      : { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 8000,
  });
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS dokan_users (
  id SERIAL PRIMARY KEY,
  shop_name TEXT NOT NULL,
  owner_name TEXT DEFAULT '',
  mobile TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  disabled BOOLEAN NOT NULL DEFAULT false,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE dokan_users ADD COLUMN IF NOT EXISTS disabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE dokan_users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE dokan_users ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS dokan_customers (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mobile TEXT DEFAULT '',
  address TEXT DEFAULT '',
  muted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE dokan_customers ADD COLUMN IF NOT EXISTS muted BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS dokan_customers_user ON dokan_customers(user_id);
CREATE TABLE IF NOT EXISTS dokan_ledger (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  customer_id INT NOT NULL REFERENCES dokan_customers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('baki','joma')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note TEXT DEFAULT '',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_ledger_cust ON dokan_ledger(user_id, customer_id);
CREATE TABLE IF NOT EXISTS dokan_cash (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('sale','expense')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note TEXT DEFAULT '',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_cash_user_date ON dokan_cash(user_id, entry_date);
CREATE TABLE IF NOT EXISTS dokan_products (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  qty NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit TEXT DEFAULT 'টি',
  buy_price NUMERIC(12,2) DEFAULT 0,
  sell_price NUMERIC(12,2) DEFAULT 0,
  low_at NUMERIC(12,2) DEFAULT 5,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_products_user ON dokan_products(user_id);
CREATE TABLE IF NOT EXISTS dokan_suppliers (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mobile TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_suppliers_user ON dokan_suppliers(user_id);
CREATE TABLE IF NOT EXISTS dokan_supplier_ledger (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  supplier_id INT NOT NULL REFERENCES dokan_suppliers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('due','pay')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note TEXT DEFAULT '',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_sledger_sup ON dokan_supplier_ledger(user_id, supplier_id);
CREATE TABLE IF NOT EXISTS dokan_wallets (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT DEFAULT 'cash',
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_wallets_user ON dokan_wallets(user_id);
CREATE TABLE IF NOT EXISTS dokan_wallet_tx (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dokan_users(id) ON DELETE CASCADE,
  wallet_id INT NOT NULL REFERENCES dokan_wallets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('income','expense','transfer_in','transfer_out')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  category TEXT DEFAULT '',
  note TEXT DEFAULT '',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dokan_wtx_user_date ON dokan_wallet_tx(user_id, entry_date);
CREATE INDEX IF NOT EXISTS dokan_wtx_wallet ON dokan_wallet_tx(user_id, wallet_id);
`;

async function init() {
  let lastErr;
  for (const url of candidateUrls()) {
    const p = makePool(url);
    try {
      await p.query(SCHEMA);
      pool = p;
      return;
    } catch (e) {
      lastErr = e;
      await p.end().catch(() => {});
    }
  }
  throw lastErr;
}

export async function q(text, params) {
  if (!ready) ready = init().catch((e) => { ready = null; throw e; });
  await ready;
  return pool.query(text, params);
}
