import type { Lang } from './i18n/config';

export type PublicStep = { title: string; description: string };
export type PublicFaq = { category: string; question: string; answer: string };
export type PublicFeature = { title: string; description: string };
export type PublicCopy = {
  nav: { home:string; about:string; how:string; faq:string; contact:string };
  hero: { badge:string; first:string; accent:string; description:string; primary:string; secondary:string; signIn:string };
  worker: { eyebrow:string; title:string; description:string; cta:string; steps:PublicStep[] };
  advertiser: { eyebrow:string; title:string; description:string; cta:string; steps:PublicStep[] };
  features: { eyebrow:string; title:string; description:string; items:PublicFeature[] };
  trust: { title:string; description:string };
  faq: { eyebrow:string; title:string; description:string; viewAll:string; items:PublicFaq[] };
  about: { eyebrow:string; title:string; intro:string; purposeTitle:string; purpose:string; rolesTitle:string; roles:string; featuresTitle:string };
  how: { eyebrow:string; title:string; intro:string; workerTitle:string; advertiserTitle:string };
  contact: { eyebrow:string; title:string; intro:string; supportTitle:string; support:string; login:string; faq:string; note:string };
  cta: { title:string; description:string; worker:string; advertiser:string };
  footer: { tagline:string; copyright:string };
};

export const PUBLIC_CONTENT: Record<Lang, PublicCopy> = {
en:{
 nav:{home:'Home',about:'About',how:'How it works',faq:'FAQ',contact:'Contact'},
 hero:{badge:'A CLEARER WAY TO GET WORK DONE',first:'Your Digital',accent:'Task Workspace',description:'AL Workers is an online microtask marketplace. Advertisers publish tasks with clear instructions, and workers complete them, submit proof and track approved rewards in their account.',primary:'Start Working',secondary:'Post a Task',signIn:'Login'},
 worker:{eyebrow:'FOR WORKERS',title:'Complete tasks with a clear process',description:'Find available work, understand the requirements before starting and follow each submission through review.',cta:'Create a worker account',steps:[
 {title:'Create an account',description:'Register with your email and complete the required account verification.'},
 {title:'Explore available tasks',description:'Browse the task marketplace and read each task’s instructions, reward and requirements.'},
 {title:'Complete the task',description:'Follow the advertiser’s instructions and finish the requested work.'},
 {title:'Submit screenshot or proof',description:'Send the requested evidence through the task submission form.'},
 {title:'Get reviewed and approved',description:'The advertiser reviews the submitted proof and updates its submission status.'},
 {title:'Check your wallet',description:'After approval, the task reward is reflected in your account wallet according to platform rules.'}
 ]},
 advertiser:{eyebrow:'FOR ADVERTISERS',title:'Publish work and review submissions',description:'Set up a task with clear requirements, monitor submissions and review proof from your advertiser workspace.',cta:'Create an advertiser account',steps:[
 {title:'Create an account',description:'Register and complete the account setup before publishing a task.'},
 {title:'Post a task',description:'Write clear instructions and include the proof requirements workers must follow.'},
 {title:'Set reward and budget',description:'Choose the reward per worker and the number of workers for your campaign.'},
 {title:'Receive submissions',description:'Workers submit their completed work and supporting proof through the task workflow.'},
 {title:'Review submitted proof',description:'Check each submission and approve completed work or request corrections with a reason.'},
 {title:'Manage campaign results',description:'Follow campaign progress, review outcomes and spending in your workspace.'}
 ]},
 features:{eyebrow:'ONE WORKSPACE',title:'Tools for the complete task workflow',description:'A practical set of account tools that support the marketplace from task discovery through review and account activity.',items:[
 {title:'Task marketplace',description:'Browse available tasks and review their instructions before taking part.'},
 {title:'Worker dashboard',description:'Follow your task activity, submissions and account updates.'},
 {title:'Advertiser workspace',description:'Create campaigns, track worker progress and manage your published tasks.'},
 {title:'Submission and proof review',description:'Submit evidence and review task work through the existing submission process.'},
 {title:'Wallet and transaction history',description:'View account balance and review available wallet and transaction records.'},
 {title:'Referral and support tools',description:'Access your referral area and use support tickets when you need assistance.'}
 ]},
 trust:{title:'Clear instructions. Visible status. Account-level records.',description:'Review task requirements before starting, keep proof within the task submission flow and check your own wallet and request history from your account. Rewards and payment requests follow the platform’s current rules and status.'},
 faq:{eyebrow:'QUICK ANSWERS',title:'Frequently asked questions',description:'Useful information about taking part as a worker or advertiser on AL Workers.',viewAll:'View all questions',items:[
 {category:'General',question:'What is AL Workers?',answer:'AL Workers is an online microtask marketplace where advertisers publish tasks and workers complete them by following the listed instructions and submitting proof.'},
 {category:'Worker',question:'How can I find and complete a task?',answer:'Open the task marketplace, review each task’s instructions and reward, complete the requested work and submit the required proof through the task workflow.'},
 {category:'Worker',question:'How are task submissions reviewed?',answer:'The advertiser reviews the proof submitted for a task and updates the submission status. Follow any correction instructions shown with the submission.'},
 {category:'Worker',question:'Where can I see an approved reward?',answer:'After a task is approved, review your account wallet and transaction history for the related balance and record.'},
 {category:'Advertiser',question:'How do I publish a task?',answer:'Use the task posting workflow to write the instructions, define proof requirements and set the reward and worker quantity before publishing.'},
 {category:'Advertiser',question:'How do I review worker submissions?',answer:'Open your advertiser workspace, review the proof attached to each submission and approve completed work or request corrections with a clear reason.'},
 {category:'Wallet',question:'Where can I check a deposit or withdrawal request?',answer:'Open the wallet area of your signed-in account and review the relevant request history and current status. Available methods and requirements are shown by the platform.'},
 {category:'Account and support',question:'How do I contact support?',answer:'Sign in to your account and use the support ticket area to create or follow a request. Do not include passwords or private wallet keys in a ticket.'}
 ]},
 about:{eyebrow:'ABOUT THE PLATFORM',title:'A practical workspace for online tasks',intro:'AL Workers brings workers and advertisers together through a microtask marketplace. Advertisers describe the work they need, and workers can browse listed tasks, complete the instructions and submit proof for review.',purposeTitle:'Why AL Workers exists',purpose:'The platform provides a structured workflow for publishing tasks, submitting evidence, reviewing completed work and following account activity. The goal is to make each step and its status easier to understand.',rolesTitle:'Two ways to take part',roles:'Workers use the marketplace to find work and follow their submissions. Advertisers use the task workspace to publish instructions, set campaign details and review submitted proof.',featuresTitle:'Platform tools'},
 how:{eyebrow:'HOW IT WORKS',title:'From task listing to review',intro:'AL Workers uses separate task flows for workers and advertisers. Each side can follow the steps in its account workspace.',workerTitle:'For workers',advertiserTitle:'For advertisers'},
 contact:{eyebrow:'CONTACT AND SUPPORT',title:'Get help with your account',intro:'For account-specific questions, use the support tools available after signing in. This keeps the conversation connected to the relevant account and request.',supportTitle:'Support tickets',support:'Sign in, open the Support area and create a ticket with the relevant task title, request reference and a clear explanation. Add a screenshot only when it helps explain the issue.',login:'Sign in to contact support',faq:'Read the FAQ',note:'Never send your password, one-time verification code or private wallet key to anyone, including in a support request.'},
 cta:{title:'Choose how you want to take part',description:'Create an account to explore the task marketplace or publish work for other people.',worker:'Start working',advertiser:'Publish a task'},
 footer:{tagline:'An online task workspace for workers and advertisers.',copyright:'All rights reserved.'}
},
bn:{
 nav:{home:'হোম',about:'পরিচিতি',how:'কীভাবে কাজ করে',faq:'সাধারণ জিজ্ঞাসা',contact:'যোগাযোগ'},
 hero:{badge:'কাজ সম্পন্ন করার আরও পরিষ্কার পদ্ধতি',first:'আপনার ডিজিটাল',accent:'টাস্ক ওয়ার্কস্পেস',description:'AL Workers একটি অনলাইন মাইক্রোটাস্ক মার্কেটপ্লেস। Advertiser স্পষ্ট নির্দেশনাসহ Task প্রকাশ করেন, আর Worker কাজ সম্পন্ন করে Proof জমা দেন এবং অনুমোদিত Reward-এর অবস্থা নিজের অ্যাকাউন্টে দেখেন।',primary:'Worker হিসেবে শুরু করুন',secondary:'Task প্রকাশ করুন',signIn:'লগইন'},
 worker:{eyebrow:'WORKER-দের জন্য',title:'পরিষ্কার ধাপে Task সম্পন্ন করুন',description:'উপলব্ধ কাজ খুঁজুন, শুরু করার আগে শর্ত বুঝুন এবং Review পর্যন্ত প্রতিটি Submission-এর অবস্থা অনুসরণ করুন।',cta:'Worker Account তৈরি করুন',steps:[
 {title:'অ্যাকাউন্ট তৈরি করুন',description:'ইমেইল দিয়ে নিবন্ধন করুন এবং প্রয়োজনীয় Account Verification সম্পন্ন করুন।'},
 {title:'উপলব্ধ Task দেখুন',description:'Task Marketplace ব্রাউজ করুন এবং প্রতিটি Task-এর নির্দেশনা, Reward ও শর্ত পড়ুন।'},
 {title:'Task সম্পন্ন করুন',description:'Advertiser-এর নির্দেশনা অনুসরণ করে নির্ধারিত কাজ শেষ করুন।'},
 {title:'Screenshot বা Proof জমা দিন',description:'Task Submission Form-এর মাধ্যমে প্রয়োজনীয় প্রমাণ পাঠান।'},
 {title:'Review ও Approval দেখুন',description:'Advertiser জমা দেওয়া Proof পর্যালোচনা করেন এবং Submission-এর Status আপডেট করেন।'},
 {title:'Wallet দেখুন',description:'কাজ অনুমোদিত হলে Platform-এর নিয়ম অনুযায়ী Reward আপনার Account Wallet-এ প্রতিফলিত হয়।'}
 ]},
 advertiser:{eyebrow:'ADVERTISER-দের জন্য',title:'কাজ প্রকাশ করুন এবং Submission পর্যালোচনা করুন',description:'স্পষ্ট শর্তসহ Task তৈরি করুন, Submission পর্যবেক্ষণ করুন এবং Advertiser Workspace থেকে Proof Review করুন।',cta:'Advertiser Account তৈরি করুন',steps:[
 {title:'অ্যাকাউন্ট তৈরি করুন',description:'Task প্রকাশের আগে নিবন্ধন ও Account Setup সম্পন্ন করুন।'},
 {title:'Task প্রকাশ করুন',description:'স্পষ্ট নির্দেশনা লিখুন এবং Worker-দের অনুসরণ করার Proof Requirement যোগ করুন।'},
 {title:'Reward ও Budget নির্ধারণ করুন',description:'প্রতি Worker-এর Reward এবং Campaign-এর Worker সংখ্যা নির্বাচন করুন।'},
 {title:'Submission গ্রহণ করুন',description:'Worker-রা Task সম্পন্ন করে নির্ধারিত Workflow-এর মাধ্যমে Proof জমা দেন।'},
 {title:'জমা দেওয়া Proof Review করুন',description:'প্রতিটি Submission দেখুন এবং কাজ সম্পন্ন হলে Approve করুন অথবা কারণসহ সংশোধন চান।'},
 {title:'Campaign-এর ফলাফল পরিচালনা করুন',description:'Workspace থেকে Campaign Progress, Review Result এবং Spending অনুসরণ করুন।'}
 ]},
 features:{eyebrow:'একটি WORKSPACE',title:'সম্পূর্ণ Task Workflow-এর টুলস',description:'Task খোঁজা থেকে শুরু করে Review ও Account Activity পর্যন্ত Marketplace-এর বাস্তব ধাপগুলোতে সহায়তা করে এমন টুলস।',items:[
 {title:'Task Marketplace',description:'উপলব্ধ Task দেখুন এবং অংশ নেওয়ার আগে নির্দেশনা পড়ুন।'},
 {title:'Worker Dashboard',description:'আপনার Task Activity, Submission এবং Account Update অনুসরণ করুন।'},
 {title:'Advertiser Workspace',description:'Campaign তৈরি করুন, Worker Progress দেখুন এবং প্রকাশিত Task পরিচালনা করুন।'},
 {title:'Submission ও Proof Review',description:'বিদ্যমান Submission Process-এর মাধ্যমে প্রমাণ জমা দিন ও কাজ পর্যালোচনা করুন।'},
 {title:'Wallet ও Transaction History',description:'Account Balance দেখুন এবং উপলব্ধ Wallet ও Transaction Record পর্যালোচনা করুন।'},
 {title:'Referral ও Support Tools',description:'Referral Area ব্যবহার করুন এবং সহায়তার জন্য Support Ticket তৈরি করুন।'}
 ]},
 trust:{title:'স্পষ্ট নির্দেশনা। দৃশ্যমান Status। অ্যাকাউন্টের রেকর্ড।',description:'কাজ শুরু করার আগে শর্ত পড়ুন, Task Submission-এর মধ্যেই Proof জমা দিন এবং নিজের Account থেকে Wallet ও Request History দেখুন। Reward ও Payment Request Platform-এর বর্তমান নিয়ম ও Status অনুসরণ করে।'},
 faq:{eyebrow:'দ্রুত উত্তর',title:'সাধারণ জিজ্ঞাসা',description:'AL Workers-এ Worker বা Advertiser হিসেবে অংশ নেওয়ার দরকারি তথ্য।',viewAll:'সব প্রশ্ন দেখুন',items:[
 {category:'সাধারণ',question:'AL Workers কী?',answer:'AL Workers একটি অনলাইন Microtask Marketplace, যেখানে Advertiser Task প্রকাশ করেন এবং Worker নির্দেশনা অনুসরণ করে কাজ সম্পন্ন ও Proof জমা দেন।'},
 {category:'Worker',question:'কীভাবে Task খুঁজে সম্পন্ন করব?',answer:'Task Marketplace খুলে নির্দেশনা ও Reward পড়ুন, নির্ধারিত কাজ সম্পন্ন করুন এবং Workflow-এর মাধ্যমে প্রয়োজনীয় Proof জমা দিন।'},
 {category:'Worker',question:'Task Submission কীভাবে Review হয়?',answer:'Advertiser জমা দেওয়া Proof পর্যালোচনা করেন এবং Submission Status আপডেট করেন। Submission-এ কোনো সংশোধনের নির্দেশনা থাকলে তা অনুসরণ করুন।'},
 {category:'Worker',question:'অনুমোদিত Reward কোথায় দেখব?',answer:'Task Approve হওয়ার পর সংশ্লিষ্ট Balance ও Record দেখতে Account Wallet এবং Transaction History দেখুন।'},
 {category:'Advertiser',question:'কীভাবে Task প্রকাশ করব?',answer:'Task Posting Workflow-এ নির্দেশনা লিখুন, Proof Requirement নির্ধারণ করুন এবং প্রকাশের আগে Reward ও Worker সংখ্যা ঠিক করুন।'},
 {category:'Advertiser',question:'Worker Submission কীভাবে Review করব?',answer:'Advertiser Workspace খুলে প্রতিটি Submission-এর Proof দেখুন। কাজ সম্পন্ন হলে Approve করুন অথবা স্পষ্ট কারণ দিয়ে সংশোধন চান।'},
 {category:'Wallet',question:'Deposit বা Withdrawal Request কোথায় দেখব?',answer:'লগইন করা Account-এর Wallet অংশে গিয়ে সংশ্লিষ্ট Request History ও বর্তমান Status দেখুন। উপলব্ধ Method ও শর্ত Platform-এ দেখানো হয়।'},
 {category:'Account ও Support',question:'Support-এর সঙ্গে কীভাবে যোগাযোগ করব?',answer:'Account-এ Login করে Support Ticket Area থেকে Ticket তৈরি করুন বা আগের Request অনুসরণ করুন। Ticket-এ Password বা Private Wallet Key দেবেন না।'}
 ]},
 about:{eyebrow:'প্ল্যাটফর্ম পরিচিতি',title:'অনলাইন Task-এর জন্য একটি কার্যকর Workspace',intro:'AL Workers একটি Microtask Marketplace-এর মাধ্যমে Worker ও Advertiser-কে যুক্ত করে। Advertiser কাজের বিবরণ প্রকাশ করেন, আর Worker তালিকাভুক্ত Task দেখে কাজ সম্পন্ন ও Review-এর জন্য Proof জমা দিতে পারেন।',purposeTitle:'AL Workers-এর উদ্দেশ্য',purpose:'Task প্রকাশ, প্রমাণ জমা, সম্পন্ন কাজ পর্যালোচনা এবং Account Activity অনুসরণের জন্য Platform একটি নির্দিষ্ট Workflow দেয়। লক্ষ্য হলো প্রতিটি ধাপ ও তার Status সহজে বোঝানো।',rolesTitle:'অংশ নেওয়ার দুটি উপায়',roles:'Worker Marketplace থেকে কাজ খুঁজে Submission অনুসরণ করেন। Advertiser Task Workspace থেকে নির্দেশনা প্রকাশ, Campaign Details নির্ধারণ এবং জমা দেওয়া Proof Review করেন।',featuresTitle:'প্ল্যাটফর্মের টুলস'},
 how:{eyebrow:'কীভাবে কাজ করে',title:'Task Listing থেকে Review পর্যন্ত',intro:'AL Workers-এ Worker ও Advertiser-এর জন্য আলাদা Task Flow রয়েছে। উভয় পক্ষই নিজ নিজ Account Workspace থেকে ধাপগুলো অনুসরণ করতে পারেন।',workerTitle:'Worker-এর জন্য',advertiserTitle:'Advertiser-এর জন্য'},
 contact:{eyebrow:'যোগাযোগ ও সহায়তা',title:'আপনার Account-এর জন্য সহায়তা নিন',intro:'Account-সংক্রান্ত প্রশ্নের জন্য Login করার পর Support Tools ব্যবহার করুন। এতে কথোপকথনটি সংশ্লিষ্ট Account ও Request-এর সঙ্গে যুক্ত থাকে।',supportTitle:'Support Ticket',support:'Login করে Support Area খুলুন এবং Task Title, Request Reference ও সমস্যার স্পষ্ট বিবরণ দিয়ে Ticket তৈরি করুন। সমস্যা বোঝাতে সহায়ক হলে Screenshot দিন।',login:'Support-এর জন্য Login করুন',faq:'FAQ পড়ুন',note:'কাউকে Password, একবার ব্যবহারযোগ্য Verification Code বা Private Wallet Key পাঠাবেন না—Support Request-এও নয়।'},
 cta:{title:'কীভাবে অংশ নেবেন বেছে নিন',description:'Task Marketplace দেখতে অথবা অন্যদের জন্য কাজ প্রকাশ করতে Account তৈরি করুন।',worker:'কাজ শুরু করুন',advertiser:'Task প্রকাশ করুন'},
 footer:{tagline:'Worker ও Advertiser-এর জন্য অনলাইন Task Workspace।',copyright:'সর্বস্বত্ব সংরক্ষিত।'}
},
hi:{
 nav:{home:'होम',about:'परिचय',how:'कैसे काम करता है',faq:'सामान्य प्रश्न',contact:'संपर्क'},
 hero:{badge:'काम पूरा करने का एक स्पष्ट तरीका',first:'आपका डिजिटल',accent:'टास्क वर्कस्पेस',description:'AL Workers एक ऑनलाइन माइक्रोटास्क मार्केटप्लेस है। विज्ञापनदाता स्पष्ट निर्देशों के साथ कार्य प्रकाशित करते हैं, और कर्मचारी उन्हें पूरा करके प्रमाण जमा करते हैं तथा स्वीकृत पुरस्कार अपने खाते में देख सकते हैं।',primary:'काम शुरू करें',secondary:'कार्य प्रकाशित करें',signIn:'लॉगिन'},
 worker:{eyebrow:'कर्मचारियों के लिए',title:'स्पष्ट चरणों के साथ कार्य पूरे करें',description:'उपलब्ध काम खोजें, शुरू करने से पहले आवश्यकताएँ समझें और समीक्षा तक हर सबमिशन की स्थिति देखें।',cta:'कर्मचारी खाता बनाएँ',steps:[
 {title:'खाता बनाएँ',description:'अपने ईमेल से पंजीकरण करें और आवश्यक खाता सत्यापन पूरा करें।'},
 {title:'उपलब्ध कार्य देखें',description:'टास्क मार्केटप्लेस ब्राउज़ करें और निर्देश, पुरस्कार तथा आवश्यकताएँ पढ़ें।'},
 {title:'कार्य पूरा करें',description:'विज्ञापनदाता के निर्देशों का पालन करके अनुरोधित काम पूरा करें।'},
 {title:'स्क्रीनशॉट या प्रमाण भेजें',description:'टास्क सबमिशन फ़ॉर्म के माध्यम से आवश्यक प्रमाण जमा करें।'},
 {title:'समीक्षा और स्वीकृति देखें',description:'विज्ञापनदाता प्रमाण की समीक्षा करता है और सबमिशन की स्थिति अपडेट करता है।'},
 {title:'वॉलेट देखें',description:'कार्य स्वीकृत होने के बाद प्लेटफ़ॉर्म के नियमों के अनुसार पुरस्कार आपके खाते के वॉलेट में दिखता है।'}
 ]},
 advertiser:{eyebrow:'विज्ञापनदाताओं के लिए',title:'काम प्रकाशित करें और सबमिशन की समीक्षा करें',description:'स्पष्ट आवश्यकताओं के साथ कार्य बनाएँ, सबमिशन देखें और अपने विज्ञापनदाता वर्कस्पेस से प्रमाण की समीक्षा करें।',cta:'विज्ञापनदाता खाता बनाएँ',steps:[
 {title:'खाता बनाएँ',description:'कार्य प्रकाशित करने से पहले पंजीकरण और खाता सेटअप पूरा करें।'},
 {title:'कार्य प्रकाशित करें',description:'स्पष्ट निर्देश लिखें और आवश्यक प्रमाण की शर्तें बताएँ।'},
 {title:'पुरस्कार और बजट तय करें',description:'प्रति कर्मचारी पुरस्कार और अभियान में कर्मचारियों की संख्या चुनें।'},
 {title:'सबमिशन प्राप्त करें',description:'कर्मचारी काम पूरा करके कार्य प्रक्रिया के माध्यम से प्रमाण भेजते हैं।'},
 {title:'जमा प्रमाण की समीक्षा करें',description:'हर सबमिशन देखें और पूरा काम स्वीकृत करें या कारण सहित सुधार माँगें।'},
 {title:'अभियान के परिणाम प्रबंधित करें',description:'अपने वर्कस्पेस में अभियान की प्रगति, समीक्षा और खर्च देखें।'}
 ]},
 features:{eyebrow:'एक वर्कस्पेस',title:'पूरी कार्य प्रक्रिया के लिए टूल',description:'कार्य खोजने से लेकर समीक्षा और खाता गतिविधि तक मार्केटप्लेस की वास्तविक प्रक्रिया में मदद करने वाले टूल।',items:[
 {title:'टास्क मार्केटप्लेस',description:'उपलब्ध कार्य ब्राउज़ करें और भाग लेने से पहले निर्देश पढ़ें।'},
 {title:'कर्मचारी डैशबोर्ड',description:'अपनी कार्य गतिविधि, सबमिशन और खाता अपडेट देखें।'},
 {title:'विज्ञापनदाता वर्कस्पेस',description:'अभियान बनाएँ, कर्मचारियों की प्रगति देखें और प्रकाशित कार्य प्रबंधित करें।'},
 {title:'सबमिशन और प्रमाण समीक्षा',description:'मौजूदा सबमिशन प्रक्रिया में प्रमाण भेजें और कार्य की समीक्षा करें।'},
 {title:'वॉलेट और लेनदेन इतिहास',description:'खाता शेष देखें और उपलब्ध वॉलेट तथा लेनदेन रिकॉर्ड जाँचें।'},
 {title:'रेफ़रल और सहायता टूल',description:'रेफ़रल क्षेत्र खोलें और सहायता के लिए सपोर्ट टिकट का उपयोग करें।'}
 ]},
 trust:{title:'स्पष्ट निर्देश। दिखाई देने वाली स्थिति। खाते के रिकॉर्ड।',description:'शुरू करने से पहले आवश्यकताएँ पढ़ें, कार्य सबमिशन प्रक्रिया में प्रमाण भेजें और अपने खाते से वॉलेट तथा अनुरोध इतिहास देखें। पुरस्कार और भुगतान अनुरोध प्लेटफ़ॉर्म के वर्तमान नियमों और स्थिति के अनुसार चलते हैं।'},
 faq:{eyebrow:'त्वरित उत्तर',title:'अक्सर पूछे जाने वाले प्रश्न',description:'AL Workers पर कर्मचारी या विज्ञापनदाता के रूप में भाग लेने की उपयोगी जानकारी।',viewAll:'सभी प्रश्न देखें',items:[
 {category:'सामान्य',question:'AL Workers क्या है?',answer:'AL Workers एक ऑनलाइन माइक्रोटास्क मार्केटप्लेस है जहाँ विज्ञापनदाता कार्य प्रकाशित करते हैं और कर्मचारी निर्देशों के अनुसार काम पूरा करके प्रमाण जमा करते हैं।'},
 {category:'कर्मचारी',question:'मैं कार्य कैसे खोजूँ और पूरा करूँ?',answer:'टास्क मार्केटप्लेस खोलें, निर्देश और पुरस्कार पढ़ें, अनुरोधित काम पूरा करें और प्रक्रिया के माध्यम से आवश्यक प्रमाण भेजें।'},
 {category:'कर्मचारी',question:'कार्य सबमिशन की समीक्षा कैसे होती है?',answer:'विज्ञापनदाता जमा किए गए प्रमाण की समीक्षा करता है और सबमिशन की स्थिति अपडेट करता है। सबमिशन में दिखाए गए सुधार निर्देशों का पालन करें।'},
 {category:'कर्मचारी',question:'स्वीकृत पुरस्कार कहाँ देखूँ?',answer:'कार्य स्वीकृत होने के बाद संबंधित शेष और रिकॉर्ड के लिए अपने खाते का वॉलेट और लेनदेन इतिहास देखें।'},
 {category:'विज्ञापनदाता',question:'मैं कार्य कैसे प्रकाशित करूँ?',answer:'कार्य पोस्टिंग प्रक्रिया में निर्देश लिखें, प्रमाण की आवश्यकताएँ तय करें और प्रकाशित करने से पहले पुरस्कार तथा कर्मचारियों की संख्या चुनें।'},
 {category:'विज्ञापनदाता',question:'मैं कर्मचारियों के सबमिशन की समीक्षा कैसे करूँ?',answer:'विज्ञापनदाता वर्कस्पेस खोलें, हर सबमिशन का प्रमाण देखें और पूरा काम स्वीकृत करें या स्पष्ट कारण के साथ सुधार माँगें।'},
 {category:'वॉलेट',question:'जमा या निकासी अनुरोध कहाँ देखें?',answer:'अपने साइन-इन खाते का वॉलेट खोलें और संबंधित अनुरोध इतिहास तथा वर्तमान स्थिति देखें। उपलब्ध तरीके और आवश्यकताएँ प्लेटफ़ॉर्म पर दिखाई जाती हैं।'},
 {category:'खाता और सहायता',question:'सहायता से कैसे संपर्क करूँ?',answer:'अपने खाते में लॉगिन करें और सपोर्ट टिकट क्षेत्र से अनुरोध बनाएँ या उसका अनुसरण करें। टिकट में पासवर्ड या निजी वॉलेट कुंजी न दें।'}
 ]},
 about:{eyebrow:'प्लेटफ़ॉर्म के बारे में',title:'ऑनलाइन कार्यों के लिए एक उपयोगी वर्कस्पेस',intro:'AL Workers माइक्रोटास्क मार्केटप्लेस के माध्यम से कर्मचारियों और विज्ञापनदाताओं को जोड़ता है। विज्ञापनदाता आवश्यक काम का विवरण प्रकाशित करते हैं, और कर्मचारी सूचीबद्ध कार्यों को पूरा करके समीक्षा के लिए प्रमाण जमा कर सकते हैं।',purposeTitle:'AL Workers का उद्देश्य',purpose:'प्लेटफ़ॉर्म कार्य प्रकाशित करने, प्रमाण जमा करने, पूरे किए गए काम की समीक्षा और खाता गतिविधि देखने के लिए एक व्यवस्थित प्रक्रिया देता है। उद्देश्य हर चरण और उसकी स्थिति को समझना आसान बनाना है।',rolesTitle:'भाग लेने के दो तरीके',roles:'कर्मचारी मार्केटप्लेस से काम खोजते और सबमिशन देखते हैं। विज्ञापनदाता टास्क वर्कस्पेस में निर्देश प्रकाशित करते, अभियान विवरण तय करते और जमा प्रमाण की समीक्षा करते हैं।',featuresTitle:'प्लेटफ़ॉर्म टूल'},
 how:{eyebrow:'कैसे काम करता है',title:'कार्य सूची से समीक्षा तक',intro:'AL Workers में कर्मचारियों और विज्ञापनदाताओं के लिए अलग कार्य प्रक्रियाएँ हैं। दोनों अपने खाते के वर्कस्पेस से चरणों को देख सकते हैं।',workerTitle:'कर्मचारियों के लिए',advertiserTitle:'विज्ञापनदाताओं के लिए'},
 contact:{eyebrow:'संपर्क और सहायता',title:'अपने खाते के लिए मदद पाएँ',intro:'खाते से जुड़े प्रश्नों के लिए लॉगिन के बाद उपलब्ध सपोर्ट टूल का उपयोग करें। इससे बातचीत संबंधित खाते और अनुरोध से जुड़ी रहती है।',supportTitle:'सपोर्ट टिकट',support:'लॉगिन करें, Support क्षेत्र खोलें और संबंधित कार्य का शीर्षक, अनुरोध संदर्भ और समस्या का स्पष्ट विवरण देकर टिकट बनाएँ। समस्या समझाने में उपयोगी हो तो स्क्रीनशॉट जोड़ें।',login:'सपोर्ट के लिए लॉगिन करें',faq:'FAQ पढ़ें',note:'अपना पासवर्ड, एक बार इस्तेमाल होने वाला सत्यापन कोड या निजी वॉलेट कुंजी किसी को न भेजें—सपोर्ट अनुरोध में भी नहीं।'},
 cta:{title:'भाग लेने का तरीका चुनें',description:'टास्क मार्केटप्लेस देखने या दूसरों के लिए काम प्रकाशित करने हेतु खाता बनाएँ।',worker:'काम शुरू करें',advertiser:'कार्य प्रकाशित करें'},
 footer:{tagline:'कर्मचारियों और विज्ञापनदाताओं के लिए ऑनलाइन कार्य वर्कस्पेस।',copyright:'सर्वाधिकार सुरक्षित।'}
},
es:{
 nav:{home:'Inicio',about:'Acerca de',how:'Cómo funciona',faq:'Preguntas frecuentes',contact:'Contacto'},
 hero:{badge:'UNA FORMA MÁS CLARA DE TRABAJAR',first:'Tu espacio digital de',accent:'Tareas',description:'AL Workers es un mercado de microtareas en línea. Los anunciantes publican tareas con instrucciones claras y los trabajadores las completan, envían pruebas y consultan las recompensas aprobadas en su cuenta.',primary:'Empezar a trabajar',secondary:'Publicar una tarea',signIn:'Iniciar sesión'},
 worker:{eyebrow:'PARA TRABAJADORES',title:'Completa tareas con un proceso claro',description:'Encuentra trabajos disponibles, entiende los requisitos antes de empezar y sigue cada envío durante la revisión.',cta:'Crear cuenta de trabajador',steps:[
 {title:'Crea una cuenta',description:'Regístrate con tu correo electrónico y completa la verificación necesaria.'},
 {title:'Explora las tareas disponibles',description:'Consulta el mercado de tareas y lee las instrucciones, recompensas y requisitos.'},
 {title:'Completa la tarea',description:'Sigue las instrucciones del anunciante y realiza el trabajo solicitado.'},
 {title:'Envía una captura o prueba',description:'Presenta las evidencias solicitadas mediante el formulario de envío de tareas.'},
 {title:'Espera la revisión y aprobación',description:'El anunciante revisa las pruebas enviadas y actualiza el estado del envío.'},
 {title:'Consulta tu cartera',description:'Después de la aprobación, la recompensa aparece en la cartera de tu cuenta según las reglas de la plataforma.'}
 ]},
 advertiser:{eyebrow:'PARA ANUNCIANTES',title:'Publica trabajo y revisa los envíos',description:'Configura una tarea con requisitos claros, supervisa los envíos y revisa las pruebas desde tu espacio de anunciante.',cta:'Crear cuenta de anunciante',steps:[
 {title:'Crea una cuenta',description:'Regístrate y completa la configuración antes de publicar una tarea.'},
 {title:'Publica una tarea',description:'Redacta instrucciones claras e incluye los requisitos de prueba.'},
 {title:'Define la recompensa y el presupuesto',description:'Elige la recompensa por trabajador y la cantidad de trabajadores de la campaña.'},
 {title:'Recibe los envíos',description:'Los trabajadores envían el trabajo realizado y las pruebas mediante el flujo de tareas.'},
 {title:'Revisa las pruebas enviadas',description:'Comprueba cada envío y aprueba el trabajo terminado o solicita correcciones con un motivo.'},
 {title:'Gestiona los resultados de la campaña',description:'Consulta el progreso, las revisiones y el gasto de la campaña en tu espacio de trabajo.'}
 ]},
 features:{eyebrow:'UN SOLO ESPACIO',title:'Herramientas para todo el flujo de tareas',description:'Herramientas prácticas que acompañan el mercado desde el descubrimiento de tareas hasta la revisión y la actividad de la cuenta.',items:[
 {title:'Mercado de tareas',description:'Explora tareas disponibles y revisa las instrucciones antes de participar.'},
 {title:'Panel del trabajador',description:'Consulta tu actividad, tus envíos y las actualizaciones de tu cuenta.'},
 {title:'Espacio del anunciante',description:'Crea campañas, sigue el progreso de los trabajadores y gestiona tus tareas.'},
 {title:'Envíos y revisión de pruebas',description:'Envía evidencias y revisa el trabajo mediante el proceso de envío existente.'},
 {title:'Cartera e historial de transacciones',description:'Consulta el saldo de la cuenta y los registros disponibles de cartera y transacciones.'},
 {title:'Herramientas de referidos y soporte',description:'Accede al área de referidos y utiliza los tickets de soporte cuando necesites ayuda.'}
 ]},
 trust:{title:'Instrucciones claras. Estado visible. Registros de cuenta.',description:'Revisa los requisitos antes de empezar, envía las pruebas dentro del flujo de tareas y consulta tu cartera y el historial de solicitudes desde tu cuenta. Las recompensas y solicitudes de pago siguen las reglas y el estado actuales de la plataforma.'},
 faq:{eyebrow:'RESPUESTAS RÁPIDAS',title:'Preguntas frecuentes',description:'Información útil para participar como trabajador o anunciante en AL Workers.',viewAll:'Ver todas las preguntas',items:[
 {category:'General',question:'¿Qué es AL Workers?',answer:'AL Workers es un mercado de microtareas en línea donde los anunciantes publican tareas y los trabajadores las completan siguiendo las instrucciones y enviando pruebas.'},
 {category:'Trabajador',question:'¿Cómo encuentro y completo una tarea?',answer:'Abre el mercado de tareas, revisa las instrucciones y la recompensa, completa el trabajo solicitado y envía las pruebas requeridas mediante el flujo de tareas.'},
 {category:'Trabajador',question:'¿Cómo se revisan los envíos?',answer:'El anunciante revisa las pruebas enviadas para una tarea y actualiza el estado del envío. Sigue las instrucciones de corrección que aparezcan.'},
 {category:'Trabajador',question:'¿Dónde puedo ver una recompensa aprobada?',answer:'Después de aprobarse una tarea, consulta la cartera de tu cuenta y el historial de transacciones para ver el saldo y el registro correspondiente.'},
 {category:'Anunciante',question:'¿Cómo publico una tarea?',answer:'Utiliza el proceso de publicación para escribir las instrucciones, definir las pruebas requeridas y establecer la recompensa y la cantidad de trabajadores antes de publicar.'},
 {category:'Anunciante',question:'¿Cómo reviso los envíos de los trabajadores?',answer:'Abre tu espacio de anunciante, revisa las pruebas de cada envío y aprueba el trabajo terminado o solicita correcciones con un motivo claro.'},
 {category:'Cartera',question:'¿Dónde puedo consultar una solicitud de depósito o retiro?',answer:'Abre la sección de cartera de tu cuenta y consulta el historial de solicitudes y su estado actual. La plataforma muestra los métodos y requisitos disponibles.'},
 {category:'Cuenta y soporte',question:'¿Cómo contacto con soporte?',answer:'Inicia sesión y utiliza el área de tickets de soporte para crear o seguir una solicitud. No incluyas contraseñas ni claves privadas de cartera.'}
 ]},
 about:{eyebrow:'ACERCA DE LA PLATAFORMA',title:'Un espacio práctico para tareas en línea',intro:'AL Workers conecta a trabajadores y anunciantes mediante un mercado de microtareas. Los anunciantes describen el trabajo que necesitan y los trabajadores pueden consultar las tareas, completar las instrucciones y enviar pruebas para su revisión.',purposeTitle:'Para qué existe AL Workers',purpose:'La plataforma ofrece un flujo estructurado para publicar tareas, enviar evidencias, revisar el trabajo completado y consultar la actividad de la cuenta. El objetivo es que cada paso y su estado sean fáciles de entender.',rolesTitle:'Dos formas de participar',roles:'Los trabajadores utilizan el mercado para encontrar tareas y seguir sus envíos. Los anunciantes utilizan el espacio de tareas para publicar instrucciones, definir los detalles de la campaña y revisar las pruebas enviadas.',featuresTitle:'Herramientas de la plataforma'},
 how:{eyebrow:'CÓMO FUNCIONA',title:'De la tarea publicada a la revisión',intro:'AL Workers utiliza flujos de tareas separados para trabajadores y anunciantes. Cada parte puede seguir los pasos desde el espacio de su cuenta.',workerTitle:'Para trabajadores',advertiserTitle:'Para anunciantes'},
 contact:{eyebrow:'CONTACTO Y SOPORTE',title:'Obtén ayuda con tu cuenta',intro:'Para consultas específicas de tu cuenta, utiliza las herramientas de soporte disponibles tras iniciar sesión. Así la conversación queda vinculada a la cuenta y solicitud correspondientes.',supportTitle:'Tickets de soporte',support:'Inicia sesión, abre el área de soporte y crea un ticket con el título de la tarea, la referencia de la solicitud y una explicación clara. Añade una captura solo cuando ayude a explicar el problema.',login:'Iniciar sesión para contactar con soporte',faq:'Leer las preguntas frecuentes',note:'Nunca envíes tu contraseña, código de verificación de un solo uso ni clave privada de cartera, tampoco en una solicitud de soporte.'},
 cta:{title:'Elige cómo participar',description:'Crea una cuenta para explorar el mercado de tareas o publicar trabajo para otras personas.',worker:'Empezar a trabajar',advertiser:'Publicar una tarea'},
 footer:{tagline:'Un espacio de tareas en línea para trabajadores y anunciantes.',copyright:'Todos los derechos reservados.'}
},
id:{
 nav:{home:'Beranda',about:'Tentang',how:'Cara kerja',faq:'FAQ',contact:'Kontak'},
 hero:{badge:'CARA YANG LEBIH JELAS UNTUK MENYELESAIKAN PEKERJAAN',first:'Ruang Kerja Tugas',accent:'Digital Anda',description:'AL Workers adalah marketplace tugas mikro online. Pengiklan menerbitkan tugas dengan instruksi yang jelas, lalu pekerja menyelesaikannya, mengirim bukti, dan memeriksa reward yang disetujui di akun mereka.',primary:'Mulai Bekerja',secondary:'Posting Tugas',signIn:'Masuk'},
 worker:{eyebrow:'UNTUK PEKERJA',title:'Selesaikan tugas dengan proses yang jelas',description:'Temukan pekerjaan yang tersedia, pahami persyaratannya sebelum memulai, dan ikuti setiap kiriman selama proses peninjauan.',cta:'Buat akun pekerja',steps:[
 {title:'Buat akun',description:'Daftar menggunakan email dan selesaikan verifikasi akun yang diperlukan.'},
 {title:'Jelajahi tugas tersedia',description:'Telusuri marketplace tugas dan baca instruksi, reward, serta persyaratan setiap tugas.'},
 {title:'Selesaikan tugas',description:'Ikuti instruksi pengiklan dan selesaikan pekerjaan yang diminta.'},
 {title:'Kirim tangkapan layar atau bukti',description:'Kirim bukti yang diminta melalui formulir pengiriman tugas.'},
 {title:'Tunggu peninjauan dan persetujuan',description:'Pengiklan meninjau bukti yang dikirim dan memperbarui status pengiriman.'},
 {title:'Periksa dompet Anda',description:'Setelah disetujui, reward tugas tercatat di dompet akun sesuai aturan platform.'}
 ]},
 advertiser:{eyebrow:'UNTUK PENGIKLAN',title:'Terbitkan pekerjaan dan tinjau kiriman',description:'Siapkan tugas dengan persyaratan jelas, pantau kiriman dan tinjau bukti dari ruang kerja pengiklan.',cta:'Buat akun pengiklan',steps:[
 {title:'Buat akun',description:'Daftar dan selesaikan pengaturan akun sebelum menerbitkan tugas.'},
 {title:'Posting tugas',description:'Tulis instruksi yang jelas dan sertakan persyaratan bukti bagi pekerja.'},
 {title:'Atur reward dan anggaran',description:'Pilih reward per pekerja dan jumlah pekerja untuk kampanye.'},
 {title:'Terima kiriman',description:'Pekerja mengirim pekerjaan yang selesai beserta bukti melalui alur tugas.'},
 {title:'Tinjau bukti yang dikirim',description:'Periksa setiap kiriman lalu setujui pekerjaan selesai atau minta perbaikan dengan alasan.'},
 {title:'Kelola hasil kampanye',description:'Pantau kemajuan kampanye, hasil peninjauan, dan pengeluaran dari ruang kerja.'}
 ]},
 features:{eyebrow:'SATU RUANG KERJA',title:'Alat untuk seluruh alur tugas',description:'Fitur akun praktis yang mendukung marketplace mulai dari menemukan tugas hingga peninjauan dan aktivitas akun.',items:[
 {title:'Marketplace tugas',description:'Jelajahi tugas tersedia dan tinjau instruksinya sebelum ikut bekerja.'},
 {title:'Dasbor pekerja',description:'Pantau aktivitas tugas, kiriman, dan pembaruan akun Anda.'},
 {title:'Ruang kerja pengiklan',description:'Buat kampanye, pantau kemajuan pekerja, dan kelola tugas yang diterbitkan.'},
 {title:'Pengiriman dan tinjauan bukti',description:'Kirim bukti dan tinjau pekerjaan melalui proses pengiriman yang tersedia.'},
 {title:'Dompet dan riwayat transaksi',description:'Lihat saldo akun dan tinjau catatan dompet serta transaksi yang tersedia.'},
 {title:'Alat referral dan dukungan',description:'Akses area referral dan gunakan tiket dukungan saat membutuhkan bantuan.'}
 ]},
 trust:{title:'Instruksi jelas. Status terlihat. Catatan akun.',description:'Periksa persyaratan sebelum memulai, kirim bukti melalui alur tugas, dan lihat dompet serta riwayat permintaan dari akun Anda. Reward dan permintaan pembayaran mengikuti aturan dan status platform saat ini.'},
 faq:{eyebrow:'JAWABAN CEPAT',title:'Pertanyaan yang sering diajukan',description:'Informasi berguna untuk berpartisipasi sebagai pekerja atau pengiklan di AL Workers.',viewAll:'Lihat semua pertanyaan',items:[
 {category:'Umum',question:'Apa itu AL Workers?',answer:'AL Workers adalah marketplace tugas mikro online tempat pengiklan menerbitkan tugas dan pekerja menyelesaikannya dengan mengikuti instruksi serta mengirim bukti.'},
 {category:'Pekerja',question:'Bagaimana cara menemukan dan menyelesaikan tugas?',answer:'Buka marketplace tugas, tinjau instruksi dan reward setiap tugas, selesaikan pekerjaan yang diminta, lalu kirim bukti yang diperlukan melalui alur tugas.'},
 {category:'Pekerja',question:'Bagaimana kiriman tugas ditinjau?',answer:'Pengiklan meninjau bukti yang dikirim untuk suatu tugas dan memperbarui status kiriman. Ikuti petunjuk perbaikan yang ditampilkan.'},
 {category:'Pekerja',question:'Di mana saya dapat melihat reward yang disetujui?',answer:'Setelah tugas disetujui, periksa dompet akun dan riwayat transaksi untuk melihat saldo serta catatan terkait.'},
 {category:'Pengiklan',question:'Bagaimana cara menerbitkan tugas?',answer:'Gunakan alur posting tugas untuk menulis instruksi, menentukan persyaratan bukti, serta menetapkan reward dan jumlah pekerja sebelum menerbitkannya.'},
 {category:'Pengiklan',question:'Bagaimana cara meninjau kiriman pekerja?',answer:'Buka ruang kerja pengiklan, periksa bukti pada setiap kiriman, lalu setujui pekerjaan yang selesai atau minta perbaikan dengan alasan yang jelas.'},
 {category:'Dompet',question:'Di mana saya dapat memeriksa permintaan deposit atau penarikan?',answer:'Buka bagian dompet pada akun yang sudah masuk dan periksa riwayat permintaan serta status terkini. Metode dan persyaratan yang tersedia ditampilkan oleh platform.'},
 {category:'Akun dan dukungan',question:'Bagaimana cara menghubungi dukungan?',answer:'Masuk ke akun dan gunakan area tiket dukungan untuk membuat atau mengikuti permintaan. Jangan sertakan kata sandi atau kunci dompet pribadi.'}
 ]},
 about:{eyebrow:'TENTANG PLATFORM',title:'Ruang kerja praktis untuk tugas online',intro:'AL Workers menghubungkan pekerja dan pengiklan melalui marketplace tugas mikro. Pengiklan menjelaskan pekerjaan yang dibutuhkan, sementara pekerja dapat menjelajahi tugas, mengikuti instruksi, dan mengirim bukti untuk ditinjau.',purposeTitle:'Tujuan AL Workers',purpose:'Platform menyediakan alur terstruktur untuk menerbitkan tugas, mengirim bukti, meninjau pekerjaan yang selesai, dan mengikuti aktivitas akun. Tujuannya agar setiap langkah dan statusnya lebih mudah dipahami.',rolesTitle:'Dua cara berpartisipasi',roles:'Pekerja menggunakan marketplace untuk menemukan pekerjaan dan memantau kiriman. Pengiklan menggunakan ruang kerja tugas untuk menerbitkan instruksi, menetapkan detail kampanye, dan meninjau bukti yang dikirim.',featuresTitle:'Alat platform'},
 how:{eyebrow:'CARA KERJA',title:'Dari daftar tugas hingga peninjauan',intro:'AL Workers memiliki alur tugas terpisah untuk pekerja dan pengiklan. Masing-masing dapat mengikuti langkahnya dari ruang kerja akun.',workerTitle:'Untuk pekerja',advertiserTitle:'Untuk pengiklan'},
 contact:{eyebrow:'KONTAK DAN DUKUNGAN',title:'Dapatkan bantuan untuk akun Anda',intro:'Untuk pertanyaan khusus akun, gunakan alat dukungan setelah masuk. Dengan begitu, percakapan terkait dengan akun dan permintaan yang tepat.',supportTitle:'Tiket dukungan',support:'Masuk, buka area Dukungan, lalu buat tiket dengan judul tugas, referensi permintaan, dan penjelasan yang jelas. Tambahkan tangkapan layar hanya jika membantu menjelaskan masalah.',login:'Masuk untuk menghubungi dukungan',faq:'Baca FAQ',note:'Jangan pernah mengirim kata sandi, kode verifikasi sekali pakai, atau kunci dompet pribadi kepada siapa pun, termasuk melalui tiket dukungan.'},
 cta:{title:'Pilih cara Anda berpartisipasi',description:'Buat akun untuk menjelajahi marketplace tugas atau menerbitkan pekerjaan bagi orang lain.',worker:'Mulai bekerja',advertiser:'Posting tugas'},
 footer:{tagline:'Ruang kerja tugas online untuk pekerja dan pengiklan.',copyright:'Hak cipta dilindungi.'}
},
pt:{
 nav:{home:'Início',about:'Sobre',how:'Como funciona',faq:'Perguntas frequentes',contact:'Contato'},
 hero:{badge:'UMA FORMA MAIS CLARA DE REALIZAR TAREFAS',first:'Seu Espaço Digital de',accent:'Tarefas',description:'A AL Workers é um marketplace de microtarefas online. Anunciantes publicam tarefas com instruções claras e trabalhadores as concluem, enviam comprovantes e acompanham as recompensas aprovadas na conta.',primary:'Começar a trabalhar',secondary:'Publicar uma tarefa',signIn:'Entrar'},
 worker:{eyebrow:'PARA TRABALHADORES',title:'Conclua tarefas com um processo claro',description:'Encontre trabalhos disponíveis, entenda os requisitos antes de começar e acompanhe cada envio durante a análise.',cta:'Criar conta de trabalhador',steps:[
 {title:'Crie uma conta',description:'Cadastre-se com seu e-mail e conclua a verificação necessária da conta.'},
 {title:'Explore as tarefas disponíveis',description:'Navegue pelo marketplace e leia instruções, recompensas e requisitos de cada tarefa.'},
 {title:'Conclua a tarefa',description:'Siga as instruções do anunciante e realize o trabalho solicitado.'},
 {title:'Envie captura de tela ou comprovante',description:'Envie as evidências solicitadas pelo formulário de submissão da tarefa.'},
 {title:'Aguarde a análise e aprovação',description:'O anunciante analisa o comprovante enviado e atualiza o status da submissão.'},
 {title:'Consulte sua carteira',description:'Após a aprovação, a recompensa aparece na carteira da conta conforme as regras da plataforma.'}
 ]},
 advertiser:{eyebrow:'PARA ANUNCIANTES',title:'Publique trabalhos e analise envios',description:'Configure uma tarefa com requisitos claros, acompanhe os envios e analise comprovantes no seu espaço de anunciante.',cta:'Criar conta de anunciante',steps:[
 {title:'Crie uma conta',description:'Cadastre-se e conclua a configuração da conta antes de publicar uma tarefa.'},
 {title:'Publique uma tarefa',description:'Escreva instruções claras e inclua os requisitos de comprovação.'},
 {title:'Defina recompensa e orçamento',description:'Escolha a recompensa por trabalhador e a quantidade de trabalhadores da campanha.'},
 {title:'Receba submissões',description:'Os trabalhadores enviam o trabalho concluído e os comprovantes pelo fluxo da tarefa.'},
 {title:'Analise os comprovantes enviados',description:'Confira cada envio e aprove o trabalho concluído ou solicite correções com um motivo.'},
 {title:'Gerencie os resultados da campanha',description:'Acompanhe o progresso, os resultados das análises e os gastos no espaço de trabalho.'}
 ]},
 features:{eyebrow:'UM SÓ ESPAÇO',title:'Ferramentas para todo o fluxo de tarefas',description:'Ferramentas práticas que apoiam o marketplace desde a descoberta de tarefas até a análise e a atividade da conta.',items:[
 {title:'Marketplace de tarefas',description:'Explore tarefas disponíveis e confira as instruções antes de participar.'},
 {title:'Painel do trabalhador',description:'Acompanhe suas atividades, submissões e atualizações da conta.'},
 {title:'Espaço do anunciante',description:'Crie campanhas, acompanhe o progresso dos trabalhadores e gerencie tarefas publicadas.'},
 {title:'Submissão e análise de comprovantes',description:'Envie evidências e analise o trabalho pelo processo de submissão existente.'},
 {title:'Carteira e histórico de transações',description:'Veja o saldo da conta e consulte os registros disponíveis de carteira e transações.'},
 {title:'Ferramentas de indicação e suporte',description:'Acesse a área de indicações e use tickets de suporte quando precisar de ajuda.'}
 ]},
 trust:{title:'Instruções claras. Status visível. Registros da conta.',description:'Confira os requisitos antes de começar, envie comprovantes pelo fluxo da tarefa e consulte sua carteira e o histórico de solicitações na conta. Recompensas e solicitações de pagamento seguem as regras e os status atuais da plataforma.'},
 faq:{eyebrow:'RESPOSTAS RÁPIDAS',title:'Perguntas frequentes',description:'Informações úteis para participar como trabalhador ou anunciante na AL Workers.',viewAll:'Ver todas as perguntas',items:[
 {category:'Geral',question:'O que é a AL Workers?',answer:'A AL Workers é um marketplace de microtarefas online em que anunciantes publicam tarefas e trabalhadores as concluem seguindo as instruções e enviando comprovantes.'},
 {category:'Trabalhador',question:'Como encontro e concluo uma tarefa?',answer:'Abra o marketplace, confira as instruções e a recompensa, conclua o trabalho solicitado e envie os comprovantes exigidos pelo fluxo da tarefa.'},
 {category:'Trabalhador',question:'Como as submissões são analisadas?',answer:'O anunciante analisa os comprovantes enviados para uma tarefa e atualiza o status da submissão. Siga as instruções de correção exibidas.'},
 {category:'Trabalhador',question:'Onde vejo uma recompensa aprovada?',answer:'Depois que a tarefa for aprovada, consulte a carteira da conta e o histórico de transações para ver o saldo e o registro correspondente.'},
 {category:'Anunciante',question:'Como publico uma tarefa?',answer:'Use o fluxo de publicação para escrever as instruções, definir os requisitos de comprovação e estabelecer a recompensa e a quantidade de trabalhadores antes de publicar.'},
 {category:'Anunciante',question:'Como analiso as submissões dos trabalhadores?',answer:'Abra o espaço do anunciante, confira os comprovantes de cada envio e aprove o trabalho concluído ou solicite correções com um motivo claro.'},
 {category:'Carteira',question:'Onde consulto uma solicitação de depósito ou saque?',answer:'Abra a área da carteira na sua conta e consulte o histórico de solicitações e o status atual. Os métodos e requisitos disponíveis são mostrados pela plataforma.'},
 {category:'Conta e suporte',question:'Como entro em contato com o suporte?',answer:'Entre na sua conta e use a área de tickets de suporte para criar ou acompanhar uma solicitação. Não inclua senhas nem chaves privadas da carteira.'}
 ]},
 about:{eyebrow:'SOBRE A PLATAFORMA',title:'Um espaço prático para tarefas online',intro:'A AL Workers conecta trabalhadores e anunciantes por meio de um marketplace de microtarefas. Os anunciantes descrevem o trabalho necessário e os trabalhadores podem explorar tarefas, seguir as instruções e enviar comprovantes para análise.',purposeTitle:'O propósito da AL Workers',purpose:'A plataforma oferece um fluxo estruturado para publicar tarefas, enviar evidências, analisar trabalhos concluídos e acompanhar a atividade da conta. O objetivo é facilitar a compreensão de cada etapa e seu status.',rolesTitle:'Duas formas de participar',roles:'Os trabalhadores usam o marketplace para encontrar trabalhos e acompanhar suas submissões. Os anunciantes usam o espaço de tarefas para publicar instruções, definir detalhes da campanha e analisar os comprovantes enviados.',featuresTitle:'Ferramentas da plataforma'},
 how:{eyebrow:'COMO FUNCIONA',title:'Da tarefa publicada à análise',intro:'A AL Workers utiliza fluxos de tarefas separados para trabalhadores e anunciantes. Cada lado pode acompanhar as etapas no espaço da sua conta.',workerTitle:'Para trabalhadores',advertiserTitle:'Para anunciantes'},
 contact:{eyebrow:'CONTATO E SUPORTE',title:'Obtenha ajuda com sua conta',intro:'Para dúvidas específicas da conta, use as ferramentas de suporte disponíveis após entrar. Assim, a conversa fica vinculada à conta e à solicitação relevante.',supportTitle:'Tickets de suporte',support:'Entre na conta, abra a área de Suporte e crie um ticket com o título da tarefa, a referência da solicitação e uma explicação clara. Inclua uma captura somente quando ajudar a explicar o problema.',login:'Entrar para falar com o suporte',faq:'Consultar o FAQ',note:'Nunca envie sua senha, código de verificação de uso único ou chave privada da carteira a ninguém, inclusive em um chamado de suporte.'},
 cta:{title:'Escolha como deseja participar',description:'Crie uma conta para explorar o marketplace de tarefas ou publicar trabalho para outras pessoas.',worker:'Começar a trabalhar',advertiser:'Publicar uma tarefa'},
 footer:{tagline:'Um espaço de tarefas online para trabalhadores e anunciantes.',copyright:'Todos os direitos reservados.'}
},
ru:{
 nav:{home:'Главная',about:'О платформе',how:'Как это работает',faq:'Частые вопросы',contact:'Контакты'},
 hero:{badge:'ПОНЯТНЫЙ ПРОЦЕСС ВЫПОЛНЕНИЯ ЗАДАНИЙ',first:'Ваше цифровое',accent:'Рабочее пространство',description:'AL Workers — это онлайн-площадка микрозаданий. Рекламодатели публикуют задания с понятными инструкциями, а исполнители выполняют работу, отправляют подтверждения и отслеживают одобренные вознаграждения в аккаунте.',primary:'Начать работать',secondary:'Опубликовать задание',signIn:'Войти'},
 worker:{eyebrow:'ДЛЯ ИСПОЛНИТЕЛЕЙ',title:'Выполняйте задания по понятным шагам',description:'Находите доступную работу, изучайте требования до начала и отслеживайте каждую отправку во время проверки.',cta:'Создать аккаунт исполнителя',steps:[
 {title:'Создайте аккаунт',description:'Зарегистрируйтесь с помощью электронной почты и пройдите необходимую проверку аккаунта.'},
 {title:'Изучите доступные задания',description:'Просмотрите площадку заданий, инструкции, вознаграждения и требования.'},
 {title:'Выполните задание',description:'Следуйте инструкциям рекламодателя и выполните запрошенную работу.'},
 {title:'Отправьте снимок экрана или подтверждение',description:'Отправьте необходимые доказательства через форму выполнения задания.'},
 {title:'Дождитесь проверки и одобрения',description:'Рекламодатель проверяет отправленные подтверждения и обновляет статус.'},
 {title:'Проверьте кошелёк',description:'После одобрения вознаграждение отражается в кошельке аккаунта согласно правилам платформы.'}
 ]},
 advertiser:{eyebrow:'ДЛЯ РЕКЛАМОДАТЕЛЕЙ',title:'Публикуйте работу и проверяйте отправки',description:'Создавайте задания с понятными требованиями, отслеживайте отправки и проверяйте подтверждения в рабочем пространстве рекламодателя.',cta:'Создать аккаунт рекламодателя',steps:[
 {title:'Создайте аккаунт',description:'Зарегистрируйтесь и настройте аккаунт перед публикацией задания.'},
 {title:'Опубликуйте задание',description:'Напишите понятные инструкции и укажите требования к подтверждениям.'},
 {title:'Укажите вознаграждение и бюджет',description:'Выберите вознаграждение за одного исполнителя и количество исполнителей кампании.'},
 {title:'Получайте отправленные работы',description:'Исполнители выполняют работу и отправляют подтверждения через процесс задания.'},
 {title:'Проверяйте подтверждения',description:'Проверяйте каждую отправку и одобряйте выполненную работу либо запрашивайте исправления с указанием причины.'},
 {title:'Управляйте результатами кампании',description:'Отслеживайте ход кампании, результаты проверок и расходы в рабочем пространстве.'}
 ]},
 features:{eyebrow:'ЕДИНОЕ ПРОСТРАНСТВО',title:'Инструменты для полного цикла заданий',description:'Практичные инструменты аккаунта, которые поддерживают площадку от поиска заданий до проверки и активности аккаунта.',items:[
 {title:'Площадка заданий',description:'Просматривайте доступные задания и читайте инструкции перед участием.'},
 {title:'Панель исполнителя',description:'Следите за активностью, отправленными работами и обновлениями аккаунта.'},
 {title:'Рабочее пространство рекламодателя',description:'Создавайте кампании, отслеживайте прогресс исполнителей и управляйте заданиями.'},
 {title:'Отправка и проверка подтверждений',description:'Отправляйте доказательства и проверяйте работу в существующем процессе отправки.'},
 {title:'Кошелёк и история транзакций',description:'Просматривайте баланс аккаунта и доступные записи кошелька и транзакций.'},
 {title:'Реферальные инструменты и поддержка',description:'Открывайте реферальный раздел и создавайте обращения в поддержку.'}
 ]},
 trust:{title:'Понятные инструкции. Видимый статус. Записи аккаунта.',description:'Изучайте требования до начала, отправляйте подтверждения через процесс задания и проверяйте кошелёк и историю запросов в своём аккаунте. Вознаграждения и платёжные запросы регулируются текущими правилами платформы и их статусом.'},
 faq:{eyebrow:'КРАТКИЕ ОТВЕТЫ',title:'Часто задаваемые вопросы',description:'Полезная информация для исполнителей и рекламодателей AL Workers.',viewAll:'Все вопросы',items:[
 {category:'Общие',question:'Что такое AL Workers?',answer:'AL Workers — онлайн-площадка микрозаданий, где рекламодатели публикуют задания, а исполнители выполняют их по инструкциям и отправляют подтверждения.'},
 {category:'Исполнителям',question:'Как найти и выполнить задание?',answer:'Откройте площадку заданий, изучите инструкции и вознаграждение, выполните работу и отправьте необходимые подтверждения через процесс задания.'},
 {category:'Исполнителям',question:'Как проверяются отправленные работы?',answer:'Рекламодатель проверяет подтверждения по заданию и обновляет статус отправки. Следуйте указаниям по исправлению, если они отображаются.'},
 {category:'Исполнителям',question:'Где посмотреть одобренное вознаграждение?',answer:'После одобрения задания проверьте кошелёк аккаунта и историю транзакций, чтобы увидеть баланс и соответствующую запись.'},
 {category:'Рекламодателям',question:'Как опубликовать задание?',answer:'Используйте процесс публикации, чтобы написать инструкции, определить требования к подтверждениям и указать вознаграждение и количество исполнителей.'},
 {category:'Рекламодателям',question:'Как проверять отправки исполнителей?',answer:'Откройте рабочее пространство рекламодателя, проверьте подтверждения каждой отправки и одобрите выполненную работу либо запросите исправления с понятной причиной.'},
 {category:'Кошелёк',question:'Где проверить запрос на пополнение или вывод средств?',answer:'Откройте раздел кошелька в своём аккаунте и проверьте историю нужного запроса и текущий статус. Доступные способы и требования указаны на платформе.'},
 {category:'Аккаунт и поддержка',question:'Как связаться со службой поддержки?',answer:'Войдите в аккаунт и используйте раздел обращений в поддержку, чтобы создать запрос или отслеживать его. Не указывайте пароли и закрытые ключи кошелька.'}
 ]},
 about:{eyebrow:'О ПЛАТФОРМЕ',title:'Удобное рабочее пространство для онлайн-заданий',intro:'AL Workers объединяет исполнителей и рекламодателей на площадке микрозаданий. Рекламодатели описывают нужную работу, а исполнители просматривают задания, выполняют инструкции и отправляют подтверждения для проверки.',purposeTitle:'Цель AL Workers',purpose:'Платформа предоставляет структурированный процесс публикации заданий, отправки доказательств, проверки выполненной работы и отслеживания активности аккаунта. Цель — сделать каждый шаг и его статус понятнее.',rolesTitle:'Два способа участия',roles:'Исполнители используют площадку для поиска работы и отслеживания отправок. Рекламодатели публикуют инструкции, задают параметры кампании и проверяют отправленные подтверждения в рабочем пространстве.',featuresTitle:'Инструменты платформы'},
 how:{eyebrow:'КАК ЭТО РАБОТАЕТ',title:'От публикации задания до проверки',intro:'В AL Workers предусмотрены отдельные процессы для исполнителей и рекламодателей. Каждая сторона отслеживает шаги в своём аккаунте.',workerTitle:'Для исполнителей',advertiserTitle:'Для рекламодателей'},
 contact:{eyebrow:'КОНТАКТЫ И ПОДДЕРЖКА',title:'Получите помощь по аккаунту',intro:'По вопросам, связанным с аккаунтом, используйте инструменты поддержки после входа. Так переписка будет связана с нужным аккаунтом и запросом.',supportTitle:'Обращения в поддержку',support:'Войдите, откройте раздел поддержки и создайте обращение, указав название задания, номер запроса и понятное описание проблемы. Добавляйте снимок экрана только если он помогает объяснить ситуацию.',login:'Войти для обращения в поддержку',faq:'Читать FAQ',note:'Никому не отправляйте пароль, одноразовый код подтверждения или закрытый ключ кошелька, в том числе через обращение в поддержку.'},
 cta:{title:'Выберите способ участия',description:'Создайте аккаунт, чтобы просматривать задания или публиковать работу для других.',worker:'Начать работать',advertiser:'Опубликовать задание'},
 footer:{tagline:'Онлайн-пространство заданий для исполнителей и рекламодателей.',copyright:'Все права защищены.'}
}
};
