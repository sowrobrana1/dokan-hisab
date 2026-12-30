# দোকান হিসাব (Dokan Hisab)

Multi-user shop accounting website — free for shopkeepers.
Each shop registers with mobile + password; all data is scoped by user id.

Features: dashboard (today/month sales, expense, baki/joma, total receivable),
customers + search by name/mobile, baki ledger (বাকি দিলাম/জমা পেলাম, call button),
sales-expense, stock with low-stock warning, supplier (মহাজন) due/payment ledger.
Bangla UI, mobile-first.

## Stack
Next.js 14 (App Router) + Postgres (Supabase, shared project, separate `dokan_*` tables,
auto-created on first API request). Passwords scrypt-hashed, HMAC session cookie.

## Env (Vercel project)
- `DATABASE_URL` — Supabase Postgres pooler connection string
- `SESSION_SECRET` — long random string

## Run locally
```
npm install
DATABASE_URL=... SESSION_SECRET=... npm run dev
```
