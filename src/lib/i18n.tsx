'use client';
import { createContext, useContext, useEffect, useState } from 'react';

type Dict = Record<string, string>;

const en: Dict = {
  dashboard: 'Dashboard', findTask: 'Find Task', myTask: 'My Task', withdraw: 'Withdraw',
  addFund: 'Add Fund', profile: 'Profile', referral: 'Referral', support: 'Support',
  announcement: 'Announcement', postTask: 'Post Task', rules: 'Rules', adminPanel: 'Admin Panel',
  logout: 'Logout', balance: 'Balance', loading: 'Loading...', login: 'Login', signup: 'Create Account',
  totalEarned: 'Total Earned', approved: 'Approved', onReview: 'On Review', rejected: 'Rejected',
  totalWithdrawn: 'Total Withdrawn', weeklyEarnings: 'Weekly Earnings (Last 7 Days)',
  welcomeBonus: 'Welcome bonus', referralCode: 'Your referral code', copy: 'Copy', copied: 'Copied!',
  referredUsers: 'Referred Users', referralLink: 'Your referral link', shareLink: 'Share this link',
  title: 'Title', details: 'Details', links: 'Task Links', linkInstruction: 'What to do at this link',
  linkUrl: 'Link URL', addAnotherLink: '+ Add Another Link', price: 'Price per task (USDT)',
  workers: 'How many workers', totalPayment: 'Total payment (price x workers)', adminFee: 'Admin fee (10%)',
  grandTotal: 'Total to be deducted', proofType: 'Proof type', screenshot: 'Screenshot', text: 'Text',
  screenshotInstruction: 'What exact screenshot is required?', textInstruction: 'What exact text/info is required?',
  submitProof: 'Submit proof', proofSubmitted: 'Proof submitted! Check status in My Task.',
  approve: 'Approve', reject: 'Reject', rejectReason: 'Reject reason', report: 'Report',
  amount: 'Amount (USDT)', address: 'Your BNB Smart Chain address (0x...)',
  minWithdraw: 'Minimum withdraw is 2 USDT, no fees.', sendRequest: 'Send request',
  history: 'History', pending: 'Pending', complete: 'Complete', senderAddress: 'Address you sent from (optional)',
  txHash: 'Transaction Hash / TxID (required)', walletNote: 'Send USDT (BEP-20) to this admin wallet:',
  subject: 'Subject', detailsLabel: 'Details', createTicket: 'Create Ticket', reply: 'Reply',
  send: 'Send', upvote: 'Upvote', downvote: 'Downvote', search: 'Search users...',
  active: 'Active', restricted: 'Restricted', suspended: 'Suspended', save: 'Save',
  overview: 'Overview', users: 'Users', reports: 'Reports', siteRevenue: 'Site Revenue (10% fee)',
  recentActivity: 'Recent Activity', quickActions: 'Quick Actions', accountStatus: 'Account Status',
  earnedToday: 'Keep completing tasks to grow your balance!', language: 'Language',
  postedTasks: 'My Posted Tasks & Submitted Proofs', uploadScreenshot: 'Upload screenshot',
  uploading: 'Uploading...', fileTooLarge: 'File must be under 5 MB', invalidFile: 'Please choose an image file',
  screenshotProof: 'Screenshot proof', noSubmissions: 'No submissions yet.'
};

const bn: Dict = {
  dashboard: 'ড্যাশবোর্ড', findTask: 'টাস্ক খুঁজুন', myTask: 'আমার টাস্ক', withdraw: 'উইথড্র',
  addFund: 'অ্যাড ফান্ড', profile: 'প্রোফাইল', referral: 'রেফারেল', support: 'সাপোর্ট',
  announcement: 'ঘোষণা', postTask: 'টাস্ক দিন', rules: 'নিয়ম', adminPanel: 'অ্যাডমিন প্যানেল',
  logout: 'লগআউট', balance: 'ব্যালেন্স', loading: 'লোড হচ্ছে...', login: 'লগইন', signup: 'অ্যাকাউন্ট খুলুন',
  totalEarned: 'মোট আয়', approved: 'অ্যাপ্রুভড', onReview: 'রিভিউতে', rejected: 'রিজেক্টেড',
  totalWithdrawn: 'মোট উইথড্র', weeklyEarnings: 'সাপ্তাহিক আয় (শেষ ৭ দিন)',
  welcomeBonus: 'ওয়েলকাম বোনাস', referralCode: 'আপনার রেফারেল কোড', copy: 'কপি', copied: 'কপি হয়েছে!',
  referredUsers: 'রেফার করা ইউজার', referralLink: 'আপনার রেফারেল লিংক', shareLink: 'এই লিংক শেয়ার করুন',
  title: 'টাইটেল', details: 'বিস্তারিত', links: 'টাস্ক লিংক', linkInstruction: 'এই লিংকে কী করতে হবে',
  linkUrl: 'লিংক URL', addAnotherLink: '+ আরেকটি লিংক যোগ করুন', price: 'প্রতি কাজের দাম (USDT)',
  workers: 'কতজন কাজ করবে', totalPayment: 'মোট পেমেন্ট (দাম × সংখ্যা)', adminFee: 'অ্যাডমিন ফি (১০%)',
  grandTotal: 'সর্বমোট কাটা হবে', proofType: 'প্রমাণের ধরন', screenshot: 'স্ক্রিনশট', text: 'টেক্সট',
  screenshotInstruction: 'কী স্ক্রিনশট লাগবে ঠিক তা লিখুন?', textInstruction: 'কী টেক্সট/তথ্য লাগবে লিখুন?',
  submitProof: 'প্রমাণ জমা দিন', proofSubmitted: 'প্রমাণ জমা হয়েছে! My Task-এ স্ট্যাটাস দেখুন।',
  approve: 'অ্যাপ্রুভ', reject: 'রিজেক্ট', rejectReason: 'রিজেক্টের কারণ', report: 'রিপোর্ট',
  amount: 'পরিমাণ (USDT)', address: 'আপনার BNB Smart Chain অ্যাড্রেস (0x...)',
  minWithdraw: 'মিনিমাম উইথড্র ২ USDT, কোনো ফি নেই।', sendRequest: 'রিকোয়েস্ট পাঠান',
  history: 'হিস্ট্রি', pending: 'অপেক্ষমাণ', complete: 'সম্পন্ন', senderAddress: 'যে অ্যাড্রেস থেকে পাঠালেন (ঐচ্ছিক)',
  txHash: 'ট্রানজেকশন হ্যাশ / TxID (আবশ্যক)', walletNote: 'এই অ্যাডমিন ওয়ালেটে USDT (BEP-20) পাঠান:',
  subject: 'বিষয়', detailsLabel: 'বিস্তারিত', createTicket: 'টিকেট তৈরি করুন', reply: 'রিপ্লাই',
  send: 'পাঠান', upvote: 'সাপোর্ট', downvote: 'না', search: 'ইউজার খুঁজুন...',
  active: 'সক্রিয়', restricted: 'সীমিত', suspended: 'স্থগিত', save: 'সেভ',
  overview: 'সারসংক্ষেপ', users: 'ইউজার', reports: 'রিপোর্ট', siteRevenue: 'সাইট আয় (১০% ফি)',
  recentActivity: 'সাম্প্রতিক কার্যক্রম', quickActions: 'দ্রুত অ্যাকশন', accountStatus: 'অ্যাকাউন্ট স্ট্যাটাস',
  earnedToday: 'টাস্ক করতে থাকুন, ব্যালেন্স বাড়ান!', language: 'ভাষা',
  postedTasks: 'আমার দেওয়া টাস্ক ও জমা পড়া প্রমাণ', uploadScreenshot: 'স্ক্রিনশট আপলোড করুন',
  uploading: 'আপলোড হচ্ছে...', fileTooLarge: 'ফাইল ৫ MB-এর কম হতে হবে', invalidFile: 'অনুগ্রহ করে একটি ছবি ফাইল দিন',
  screenshotProof: 'স্ক্রিনশট প্রমাণ', noSubmissions: 'এখনো কোনো সাবমিশন নেই।'
};

export const dictionaries: Record<string, Dict> = { en, bn };

const LangCtx = createContext<{ lang: string; setLang: (l: string) => void; t: (k: string) => string }>({
  lang: 'en', setLang: () => {}, t: (k) => k
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState('en');
  useEffect(() => {
    const saved = localStorage.getItem('lang');
    if (saved === 'bn' || saved === 'en') {
      setLangState(saved);
      document.documentElement.lang = saved;
    }
  }, []);
  function setLang(l: string) {
    setLangState(l);
    localStorage.setItem('lang', l);
    document.documentElement.lang = l;
  }
  const t = (k: string) => dictionaries[lang]?.[k] ?? dictionaries.en[k] ?? k;
  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
