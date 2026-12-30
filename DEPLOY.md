# দোকান হিসাব — Deploy (একবারই, ফোন থেকে হবে)

## Step 1 — GitHub repo
GitHub-এ নতুন repo বানাও, নাম:
```
dokan-hisab
```
Public, README ছাড়া (খালি repo)। তারপর Muse-কে বলো "dokan-hisab repo তৈরি" —
Muse কোড push করে দেবে (repo-টা Muse GitHub App-এর selected list-এ যোগ করতে হতে পারে)।

## Step 2 — Vercel project
Vercel → Add New… → Project → GitHub থেকে **dokan-hisab** Import করো।
Project Name:
```
dokan-hisab
```

## Step 3 — Environment Variable (শুধু একটা)
```
DATABASE_URL
```
Value: নিউজ সাইটে (prothom-prohor-news) যেটা দিয়েছিলে হুবহু সেটাই
(Supabase Postgres pooler connection string)।

SESSION_SECRET লাগবে না — না থাকলে DATABASE_URL থেকে নিজে তৈরি হয়ে যায়।

## Step 4 — Deploy
Deploy চাপো। সাইট হবে https://dokan-hisab.vercel.app
প্রথমবার কেউ register করলেই dokan_* টেবিল নিজে তৈরি হয়ে যাবে।
নিউজের টেবিলে হাত পড়বে না — আলাদা dokan_ টেবিল।
