# দোকান হিসাব (Dokan Hisab)

Multi-user shop accounting website — free for shopkeepers.
Each shop registers with mobile + password; all data is scoped by user id.

Features: home (total wallet balance, today income/expense/net, recent transactions,
receivable/payable summary, low-stock alert), wallets (Cash/Bkash/Nagad/Bank + custom,
opening balance, transfer between wallets), transactions (income/expense per wallet,
search/filter), customers + search by name/mobile, baki ledger (বাকি দিলাম/জমা পেলাম,
call button), stock with low-stock warning, supplier (মহাজন) due/payment ledger,
daily/monthly report.
Bangla UI, mobile-first.

## Stack
Next.js 14 (App Router) + Postgres (Supabase, shared project, separate `dokan_*` tables,
auto-created on first API request). Passwords scrypt-hashed, HMAC session cookie.

## Env (Vercel project)
- `DATABASE_URL` — Supabase Postgres pooler connection string
- `SESSION_SECRET` — long random string
- `ADMIN_PASSWORD` — owner's own admin password; without it `/admin` stays closed

## Admin panel
`/admin` — login with `ADMIN_PASSWORD` (env only, never in code). Shows totals
(users, new today/this week, customers, ledger/transaction entries), user list
with search and disable/enable accounts (data kept, login + old sessions blocked).
There is intentionally no delete-user option, so accounts/data cannot be erased
from the admin panel by accident. Admin can also reset a user's password
(typed, or a one-time-shown temporary password) for support; the old password
and old sessions stop working immediately (session_version bump).

## Run locally
```
npm install
DATABASE_URL=... SESSION_SECRET=... npm run dev
```
