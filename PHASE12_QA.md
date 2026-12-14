# Phase 12 — Final QA & Release Record

## Scope
- Full TypeScript check
- Lint and production build
- Existing feature regression review
- Supabase RLS and RPC security review
- Wallet and transaction flow review
- Admin permission review
- Mobile and desktop review
- Broken links and browser console review
- Vercel production deployment verification
- Final documentation and backup

## Changes committed
- Upgraded Next.js from 14.2.15 to 16.5.1 and React to 19.3.1.
- Migrated the request gate from `middleware.ts` to `proxy.ts`; updated Supabase server cookies for Next.js 16.
- Added idempotent `supabase/migration-10-security-hardening.sql` after migration 9.
- Restricted direct profile reads to the owner and `users`-permission admins; added a username-only public profile view for marketplace joins.
- Replaced public per-user announcement-vote reads with aggregate summary and authenticated vote RPCs.
- Replaced broad referral profile reads with an owner-scoped referral RPC.
- Added ESLint 10, Next.js and TypeScript-aware flat config, React Hooks rules, plus a production command that runs lint, TypeScript, then Next build.
- Removed all three unused-code lint errors found in the prior `117 problems (3 errors, 114 warnings)` build: unused advertiser `statusFilters`, unused `SkeletonPage` import, and obsolete Admin `sendReply` handler/state.
- Removed redundant initial `setLoading(true)` calls from Add Fund and Withdraw effects; initial state already starts as loading.
- Added the missing `walletLoadError` key to both English and Bangla dictionaries.
- Preserved payment methods, fees, withdrawal minimums, escrow, balance calculations, transaction-ledger behavior, `protect_profile()`, proof/support storage migrations, logo/icon and SEO files.

## Automated checks
- **ESLint:** PASS — `npm run lint` reported 113 warnings and 0 errors. Remaining warnings are existing explicit-`any`, effect-state patterns and `<img>` usage; they remain visible as warnings, not disabled.
- **TypeScript:** PASS — `tsc --noEmit` passed; Next.js also reports `Finished TypeScript in 8.4s` during production build.
- **Next.js production build:** PASS — compiled successfully and generated 25/25 static pages.
- **Static routes/links:** reviewed App Router page routes and hardcoded internal links in app pages and navigation components; every extracted internal path mapped to an existing route, including the dynamic support-ticket route.
- **Translations:** reviewed literal `t('key')` calls across app pages/components against both dictionaries. Added the single missing key, `walletLoadError`, to EN and BN.
- **Production deployment:** PASS for final application commit `2b2e6b963591f72066ac2afc2ac58935e3902eeb`; Vercel deployment `dpl_434WfivmkaYR6zbNmewaA6try1op` reached `READY`, GitHub Vercel check succeeded, and `al-workers.vercel.app` is attached as an alias.
- The production build runs `npm run lint && npm run typecheck && next build`; a clean deployment therefore verifies all three stages.

## Not performed / release caveats
- The repository has no configured automated regression-test suite or test script.
- Supabase migration 10 and live RLS/RPC queries were NOT run. The connected Supabase account did not expose a project positively identified as AL Workers; no production database was modified.
- Authenticated Wallet/Admin financial flows were NOT run against a confirmed AL Workers database.
- Real mobile/tablet device testing, browser-console inspection and a full external-link crawl were NOT performed.
- No production database backup was created from this session.

## Database release gate
Before applying migration 10, identify the exact AL Workers Supabase project and take a verified backup. Apply `supabase/migration-10-security-hardening.sql` only after migration 9; then verify RLS/RPC behavior and authenticated wallet/admin flows against that database. No SQL migration has been applied from this session.
