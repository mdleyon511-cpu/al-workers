# AL Workers

মাইক্রোটাস্ক আর্নিং প্ল্যাটফর্ম — USDT (BNB Smart Chain) দিয়ে আয় ও পেমেন্ট।

## সেটআপ গাইড (ধাপে ধাপে)

### ১. Supabase প্রজেক্ট তৈরি
1. https://supabase.com এ ফ্রি অ্যাকাউন্ট খুলুন
2. **New Project** → নাম দিন `al-workers` → পাসওয়ার্ড দিন → Create
3. বাম সাইডবারে **SQL Editor** খুলুন → **New query**
4. এই রিপোর `supabase/schema.sql` ফাইলের পুরো কোড কপি করে পেস্ট করুন → **Run** ক্লিক করুন
   - এতে সব টেবিল, নিরাপত্তা রুল, ওয়েলকাম বোনাস (0.2), রেফারেল বোনাস (0.1), টাস্ক ফি (১০%) সেট হয়ে যাবে
5. **Phase 07 Support Center আপডেট:** আগে থেকে চালু থাকা ডেটাবেসে `supabase/migration-8-support-center.sql` ফাইলটি একবার SQL Editor-এ চালান। এটি বিদ্যমান টিকেট মুছবে না; Category এবং private attachment storage যোগ করবে। নতুন ডেটাবেসে `schema.sql`-এই আপডেট অন্তর্ভুক্ত আছে।

### ২. Supabase Auth সেটিং
1. **Authentication → Providers → Email** চালু রাখুন
2. **Authentication → Providers → Google** চালু করুন (Google Cloud Console-এ OAuth Client বানিয়ে Client ID/Secret দিন)
3. **Authentication → URL Configuration → Site URL** এ আপনার Vercel লিংক দিন (পরে Vercel লিংক পেলে আপডেট করবেন)

### ৩. Vercel-এ ডিপ্লয়
1. https://vercel.com এ GitHub দিয়ে লগইন করুন
2. **Add New → Project** → `al-workers` রিপো ইমপোর্ট করুন
3. **Environment Variables** এ ২টা ভ্যারিয়েবল দিন:
   - `NEXT_PUBLIC_SUPABASE_URL` → Supabase → Settings → API থেকে Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` → Supabase → Settings → API থেকে anon public key
4. **Deploy** ক্লিক করুন — ব্যাস, সাইট লাইভ!

### ৪. অ্যাডমিন অ্যাকাউন্ট
- `mdleyon611@gmail.com` দিয়ে সাইটে সাইনআপ করলেই সেই অ্যাকাউন্ট অটো অ্যাডমিন হবে
- Admin প্যানেলে সব কন্ট্রোল পাবেন

## ফিচার
- Email + Google লগইন, ক্যাপচা (২+৩=? স্টাইল), ইউনিক ইউজারনেম
- ওয়েলকাম বোনাস ০.২ USDT, রেফারেল বোনাস ০.১ USDT (সাইনআপে)
- টাস্ক পোস্ট (escrow + ১০% অ্যাডমিন ফি), টাস্ক করা (Screenshot/Text প্রমাণ)
- উইথড্র (মিনিমাম ২ USDT, BNB Smart Chain), অ্যাড ফান্ড (অ্যাডমিন ভেরিফাই)
- Support Ticket, Announcement + Vote, Guide & Rules, Dark/Light Mode
- Admin প্যানেল: ইউজার/টাস্ক/উইথড্র/ফান্ড/রিপোর্ট ম্যানেজমেন্ট
- Advertiser Dashboard: Campaign Overview, 3-step Task Wizard, Worker Progress, Budget/Spending Summary, Pause/Resume/Cancel ও Submission Review



## Phase 09 — Admin Control Center

Phase 09 adds campaign moderation and proof review, role-based admin sections,
read-only referral/bonus reporting, category controls, announcement edit/delete,
permission-checked support operations, and an append-only administrative audit
trail.

### Database upgrade

For an existing project, apply `supabase/migration-9-admin-control-center.sql`
in the Supabase SQL Editor **after** `migration-8-support-center.sql`.
The migration is additive and idempotent. It does not change wallet balances,
campaign fees, worker rewards, or unused-slot refund rules.

The Phase 09 migration is also appended to `supabase/schema.sql` and
`supabase/master-fix.sql` for fresh setup paths. Existing projects should run
the standalone migration file rather than re-running the full schema.

### New admin permissions

`tasks`, `referrals`, `audit_logs`, and `platform_settings` are available
to the super-admin permission editor. Financial actions remain guarded by
server-side RPC checks and explicit confirmations. Admin task moderation can
pause or resume a campaign, but does not issue advertiser refunds; cancellation
and refund remain governed by the poster-only workflow.


## Phase 12 — Security, Testing & Final Release

Phase 12 adds a private profile-row policy, a public username-only projection,
aggregate-only announcement vote reads, and an authenticated referral-history
RPC. It does not modify wallet balances, fees, withdrawal minimums, escrow,
payment methods, or transaction ledger calculations.

### Database upgrade

For an existing AL Workers database, first create a verified backup, then run
`supabase/migration-10-security-hardening.sql` **after**
`migration-9-admin-control-center.sql`. Confirm the project reference and
database identity before applying it. The migration is idempotent and includes
a PostgREST schema-cache reload. It is also appended to `schema.sql` and
`master-fix.sql` for fresh installations. Do not re-run the full schema on an
existing populated production database.

### Verification limitations

The source repository does not currently contain an automated test suite or
a lint script. `npm run typecheck` and `npm run build` are available after
dependency installation. Production database/RLS verification, authenticated
wallet/admin transaction flows, physical mobile-device testing, and browser
console checks must be completed against the confirmed AL Workers Supabase
project before declaring the release fully verified.


## Phase 13 — Task Reward Floor & RPC Hardening

- The minimum per-worker task reward is **0.02 USDT** in the application and all seven UI languages.
- The obsolete seven-argument `public.post_task` overload is removed. The current ten-argument RPC is retained with an empty `search_path`, authentication checks, and authenticated-only execute permission.
- Task escrow, the 10% platform fee, profile balance locking, and transaction ledger behavior remain unchanged.
- For an existing production database, apply `supabase/migration-13-reward-floor-and-legacy-overload.sql` after the private-proof migration. The matching timestamped Supabase CLI migration is stored under `supabase/migrations/`.
- Fresh-install SQL (`schema.sql` and `master-fix.sql`) includes the same ten-argument function and removes the obsolete overload. Do not rerun a full setup SQL file on a populated production database.

## Phase 3 — Wallet, payment and financial ledger security

Apply these migrations in order to an existing database (do not rerun a full setup SQL on a populated project):

1. `supabase/migrations/20261231104055_wallet_ledger_base.sql`
2. `supabase/migrations/20261231104058_wallet_financial_rpcs.sql`
3. `supabase/migrations/20261231104126_wallet_security_lockdown.sql`
4. `supabase/migrations/20261231104202_wallet_financial_rpc_repair.sql`
5. `supabase/migrations/20261231104930_wallet_audit_log_details_and_immutability.sql`
6. `supabase/migrations/20261231105135_wallet_deposit_review_note_required.sql`

The rollout adds request idempotency, a balanced two-line immutable USDT ledger, row-locked deposit/withdrawal/refund processing, authenticated-only financial RPCs, private financial reads, removal of direct client financial write/TRUNCATE privileges, detailed financial admin audit metadata, and append-only audit records. The wallet minimum withdrawal (2 USDT), 0.02 USDT task floor, 10% task fee, welcome/referral bonuses, exchange rate and current payment-method enablement are preserved.

Deposit review remains manual; no blockchain provider is configured. Withdrawal completion requires an actual settlement reference entered by an authorized reviewer after independent payment verification. Hash syntax validation is not blockchain confirmation.

Read-only catalog/grant/ledger verification is in `supabase/tests/wallet_payment_security.sql`. Never test production by creating a real payment or changing a real user's balance.
