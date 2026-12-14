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

