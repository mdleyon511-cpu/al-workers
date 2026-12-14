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
  screenshotProof: 'Screenshot proof', noSubmissions: 'No submissions yet.',
  managePostedTasks: 'Manage posted tasks', remainingSlots: 'Unused slots',
  pauseTask: 'Pause task', resumeTask: 'Resume task', cancelAndRefund: 'Cancel & refund',
  confirmCancelTask: 'Cancel this task and refund its unused slots?',
  taskCancelled: 'Task cancelled. Refund issued:', cancelledPendingReview: 'Existing pending proofs remain reviewable.',
  paused: 'Paused', cancelled: 'Cancelled', closed: 'Closed',
  autoApprovesIn: 'Auto-approves in', autoApprovalDue: 'Auto-approval due',
  dayShort: 'd', hourShort: 'h', minuteShort: 'm',
  paymentSettings: 'Payment Config', paymentMethod: 'Payment method',
  usdtBep20: 'USDT (BEP-20)', bkash: 'bKash', nagad: 'Nagad',
  usdtBdtRate: 'BDT per 1 USDT', bkashNumber: 'Admin bKash number', nagadNumber: 'Admin Nagad number',
  enableBkash: 'Enable bKash', enableNagad: 'Enable Nagad',
  savePaymentSettings: 'Save payment settings', paymentSettingsSaved: 'Payment settings saved.',
  paymentSettingsError: 'Could not save payment settings.',
  category: 'Category', allCategories: 'All categories', searchByTitle: 'Search tasks by title...', sortBy: 'Sort tasks',
  newestFirst: 'Newest First', highestPaying: 'Highest Paying', mostSlotsLeft: 'Most Slots Left',
  categoryYoutube: 'YouTube', categoryFacebook: 'Facebook', categoryTelegram: 'Telegram', categoryWebsiteVisit: 'Website Visit',
  categoryAppInstall: 'App Install', categorySocialMedia: 'Social Media', categoryOther: 'Other',
  alreadySubmitted: 'You already have a pending or approved submission for this task.',
  approvalRate: 'Approval Rate', completedTasksCount: 'Completed Tasks', verifiedPro: 'Verified Pro',
  notifications: 'Notifications', markAllRead: 'Mark all as read', noNotifications: 'You have no notifications yet.',
  sendToAdminNumber: 'Send to this admin number', bdtEquivalent: 'BDT equivalent',
  senderPhone: 'Sender phone number', receiverPhone: 'Receiver bKash/Nagad number',
  trxId: 'Transaction ID (TrxID)', paymentMethodUnavailable: 'This payment method is not currently available.', requestSubmitted: 'Request submitted. Admin will review it.'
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
  screenshotProof: 'স্ক্রিনশট প্রমাণ', noSubmissions: 'এখনো কোনো সাবমিশন নেই।',
  managePostedTasks: 'পোস্ট করা টাস্ক পরিচালনা করুন', remainingSlots: 'অব্যবহৃত স্লট',
  pauseTask: 'টাস্ক বিরতি দিন', resumeTask: 'টাস্ক আবার চালু করুন', cancelAndRefund: 'বাতিল ও রিফান্ড',
  confirmCancelTask: 'টাস্কটি বাতিল করে অব্যবহৃত স্লটের টাকা ফেরত দেবেন?',
  taskCancelled: 'টাস্ক বাতিল হয়েছে। ফেরত দেওয়া হয়েছে:', cancelledPendingReview: 'আগে জমা দেওয়া অপেক্ষমাণ প্রমাণগুলো রিভিউ করা যাবে।',
  paused: 'বিরতিতে', cancelled: 'বাতিল', closed: 'বন্ধ',
  autoApprovesIn: 'স্বয়ংক্রিয়ভাবে অ্যাপ্রুভ হবে', autoApprovalDue: 'স্বয়ংক্রিয় অ্যাপ্রুভের সময় হয়েছে',
  dayShort: 'দি', hourShort: 'ঘ', minuteShort: 'মি',
  paymentSettings: 'পেমেন্ট কনফিগারেশন', paymentMethod: 'পেমেন্ট পদ্ধতি',
  usdtBep20: 'USDT (BEP-20)', bkash: 'বিকাশ', nagad: 'নগদ',
  usdtBdtRate: '১ USDT-এর BDT রেট', bkashNumber: 'অ্যাডমিন বিকাশ নম্বর', nagadNumber: 'অ্যাডমিন নগদ নম্বর',
  enableBkash: 'বিকাশ চালু করুন', enableNagad: 'নগদ চালু করুন',
  savePaymentSettings: 'পেমেন্ট সেটিংস সেভ করুন', paymentSettingsSaved: 'পেমেন্ট সেটিংস সেভ হয়েছে।',
  paymentSettingsError: 'পেমেন্ট সেটিংস সেভ করা যায়নি।',
  category: 'ক্যাটাগরি', allCategories: 'সব ক্যাটাগরি', searchByTitle: 'টাইটেল দিয়ে টাস্ক খুঁজুন...', sortBy: 'টাস্ক সাজান',
  newestFirst: 'নতুন আগে', highestPaying: 'সর্বোচ্চ পেমেন্ট', mostSlotsLeft: 'সবচেয়ে বেশি খালি স্লট',
  categoryYoutube: 'ইউটিউব', categoryFacebook: 'ফেসবুক', categoryTelegram: 'টেলিগ্রাম', categoryWebsiteVisit: 'ওয়েবসাইট ভিজিট',
  categoryAppInstall: 'অ্যাপ ইনস্টল', categorySocialMedia: 'সোশ্যাল মিডিয়া', categoryOther: 'অন্যান্য',
  alreadySubmitted: 'এই টাস্কে আপনার একটি অপেক্ষমাণ বা অ্যাপ্রুভড সাবমিশন আছে।',
  approvalRate: 'অ্যাপ্রুভাল রেট', completedTasksCount: 'সম্পন্ন টাস্ক', verifiedPro: 'ভেরিফায়েড প্রো',
  notifications: 'নোটিফিকেশন', markAllRead: 'সব পড়া হয়েছে চিহ্নিত করুন', noNotifications: 'এখনো কোনো নোটিফিকেশন নেই।',
  sendToAdminNumber: 'এই অ্যাডমিন নম্বরে টাকা পাঠান', bdtEquivalent: 'BDT পরিমাণ',
  senderPhone: 'যে নম্বর থেকে পাঠিয়েছেন', receiverPhone: 'যে বিকাশ/নগদ নম্বরে টাকা নেবেন',
  trxId: 'ট্রানজেকশন ID (TrxID)', paymentMethodUnavailable: 'এই পেমেন্ট পদ্ধতিটি বর্তমানে চালু নেই।', requestSubmitted: 'রিকোয়েস্ট জমা হয়েছে। অ্যাডমিন যাচাই করবেন।'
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
