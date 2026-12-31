import type { Lang } from '@/lib/i18n/config';

export type LandingStep = { title: string; description: string };
export type LandingBenefit = { title: string; description: string };

export type LandingRoleCopy = {
  introTitle: string;
  introDescription: string;
  workerTitle: string;
  workerDescription: string;
  workerCta: string;
  workerSteps: LandingStep[];
  advertiserTitle: string;
  advertiserDescription: string;
  advertiserCta: string;
  advertiserSteps: LandingStep[];
  featuresEyebrow: string;
  featuresTitle: string;
  featuresDescription: string;
  advertiserFeatures: LandingBenefit[];
  whyEyebrow: string;
  whyTitle: string;
  whyDescription: string;
  whyPoints: LandingBenefit[];
};

export const LANDING_ROLES: Record<Lang, LandingRoleCopy> = {
  en: {
    introTitle: 'One marketplace, two clear ways to take part',
    introDescription: 'Whether you want to complete online tasks or publish work for others, AL Workers gives each role a dedicated workflow.',
    workerTitle: 'Earn by Completing Online Tasks',
    workerDescription: 'Explore listed tasks, check the instructions and reward before you begin, then submit the requested proof for advertiser review.',
    workerCta: 'Create a Worker Account',
    workerSteps: [
      { title: 'Create an Account', description: 'Register with your email and complete the account verification required by the platform.' },
      { title: 'Explore Available Tasks', description: 'Browse the marketplace and compare task instructions, requirements and listed rewards.' },
      { title: 'Choose a Task', description: 'Select a task that fits the instructions and requirements you can complete.' },
      { title: 'Complete the Required Work', description: 'Follow the advertiser’s instructions and complete the requested online activity.' },
      { title: 'Submit Proof', description: 'Send the screenshot or written evidence requested in the task submission form.' },
      { title: 'Get Approved and Receive Rewards', description: 'The advertiser reviews your proof. Approved task rewards are reflected in your account wallet.' }
    ],
    advertiserTitle: 'Grow Your Campaign with AL Workers',
    advertiserDescription: 'Turn a clearly described task into a managed campaign. Set the reward and worker quantity, then review the proof submitted through your advertiser workspace.',
    advertiserCta: 'Publish a Task',
    advertiserSteps: [
      { title: 'Create an Advertiser Account', description: 'Register or sign in to your AL Workers account to access the task-publishing workflow.' },
      { title: 'Publish a Task', description: 'Describe the work, add task links and explain exactly what workers must do.' },
      { title: 'Set Reward and Budget', description: 'Choose the reward per worker and the number of workers. The posting screen shows the campaign total and applicable platform fee.' },
      { title: 'Receive Submissions', description: 'Track incoming worker submissions and the proof attached to each task.' },
      { title: 'Review Proof', description: 'Check submitted screenshots or text proof, then approve completed work or request corrections with a reason.' },
      { title: 'Manage Your Campaign', description: 'Follow campaign status, worker submissions and review outcomes from the advertiser dashboard.' }
    ],
    featuresEyebrow: 'ADVERTISER WORKSPACE',
    featuresTitle: 'Tools to manage tasks and campaigns',
    featuresDescription: 'Use the existing advertiser workspace to publish work, review submissions and keep track of campaign and account activity.',
    advertiserFeatures: [
      { title: 'Easy Task Publishing', description: 'Create a task with a title, instructions, category, links and proof requirements.' },
      { title: 'Defined Campaign Budget', description: 'Set the reward per worker and worker quantity, with the total charge shown before posting.' },
      { title: 'Worker Submission Management', description: 'See worker submissions and their current review status in one workspace.' },
      { title: 'Proof Review', description: 'Inspect screenshot or text evidence and approve work or request a correction with a reason.' },
      { title: 'Campaign Progress Tracking', description: 'Follow campaign status, filled worker places and submission outcomes.' },
      { title: 'Advertiser Dashboard', description: 'Manage published campaigns and review activity from the advertiser area.' },
      { title: 'Wallet and Transaction Features', description: 'Access the existing wallet and transaction records to review account balance and activity.' }
    ],
    whyEyebrow: 'WHY AL WORKERS',
    whyTitle: 'A clearer workflow from publishing to review',
    whyDescription: 'The platform keeps task instructions, submissions and account activity in a structured place, so both sides can follow the steps that matter to them.',
    whyPoints: [
      { title: 'Clear task requirements', description: 'Advertisers can specify the work and proof expected before workers begin.' },
      { title: 'Separate role workflows', description: 'Workers focus on completing tasks; advertisers focus on campaigns and reviewing proof.' },
      { title: 'Visible account records', description: 'Use dashboard, wallet and transaction views to follow the activity available to your account.' }
    ]
  },
  bn: {
    introTitle: 'একটি Marketplace, অংশ নেওয়ার দুটি পরিষ্কার উপায়',
    introDescription: 'আপনি অনলাইন Task সম্পন্ন করতে চান অথবা অন্যদের জন্য কাজ প্রকাশ করতে চান—AL Workers উভয় ভূমিকার জন্য আলাদা Workflow দেয়।',
    workerTitle: 'অনলাইন টাস্ক সম্পন্ন করে Reward অর্জনের সুযোগ',
    workerDescription: 'তালিকাভুক্ত Task দেখুন, শুরু করার আগে নির্দেশনা ও Reward বুঝুন, তারপর Advertiser-এর Review-এর জন্য প্রয়োজনীয় Proof জমা দিন।',
    workerCta: 'Worker Account তৈরি করুন',
    workerSteps: [
      { title: 'অ্যাকাউন্ট তৈরি করুন', description: 'ইমেইল দিয়ে নিবন্ধন করুন এবং Platform-এর প্রয়োজনীয় Account Verification সম্পন্ন করুন।' },
      { title: 'উপলব্ধ Task দেখুন', description: 'Marketplace ব্রাউজ করে Task-এর নির্দেশনা, শর্ত ও Reward তুলনা করুন।' },
      { title: 'একটি Task বেছে নিন', description: 'যে Task-এর নির্দেশনা ও শর্ত আপনি পূরণ করতে পারবেন সেটি নির্বাচন করুন।' },
      { title: 'নির্ধারিত কাজ সম্পন্ন করুন', description: 'Advertiser-এর নির্দেশনা অনুসরণ করে অনলাইন কাজটি শেষ করুন।' },
      { title: 'Proof জমা দিন', description: 'Task Submission Form-এ চাওয়া Screenshot বা লিখিত প্রমাণ পাঠান।' },
      { title: 'Approval পেয়ে Reward দেখুন', description: 'Advertiser আপনার Proof Review করেন। অনুমোদিত Task-এর Reward আপনার Account Wallet-এ প্রতিফলিত হয়।' }
    ],
    advertiserTitle: 'AL Workers দিয়ে আপনার Campaign এগিয়ে নিন',
    advertiserDescription: 'স্পষ্টভাবে কাজের বিবরণ দিয়ে একটি Campaign তৈরি করুন। প্রতি Worker-এর Reward ও Worker সংখ্যা নির্ধারণ করুন, তারপর Advertiser Workspace থেকে জমা পড়া Proof Review করুন।',
    advertiserCta: 'Task প্রকাশ করুন',
    advertiserSteps: [
      { title: 'Advertiser Account তৈরি করুন', description: 'Task Publishing Workflow ব্যবহার করতে AL Workers-এ নিবন্ধন করুন অথবা Login করুন।' },
      { title: 'Task প্রকাশ করুন', description: 'কাজের বিবরণ লিখুন, প্রয়োজনীয় Link যোগ করুন এবং Worker-দের কী করতে হবে তা পরিষ্কারভাবে জানান।' },
      { title: 'Reward ও Budget নির্ধারণ করুন', description: 'প্রতি Worker-এর Reward ও Worker সংখ্যা বেছে নিন। Posting Screen-এ Campaign Total এবং প্রযোজ্য Platform Fee দেখানো হয়।' },
      { title: 'Submission গ্রহণ করুন', description: 'Worker-দের জমা দেওয়া কাজ এবং প্রতিটি Task-এর সঙ্গে যুক্ত Proof অনুসরণ করুন।' },
      { title: 'Proof Review করুন', description: 'Screenshot বা Text Proof দেখুন। কাজ সম্পন্ন হলে Approve করুন, অথবা কারণসহ সংশোধন চান।' },
      { title: 'Campaign পরিচালনা করুন', description: 'Advertiser Dashboard থেকে Campaign Status, Worker Submission এবং Review Result দেখুন।' }
    ],
    featuresEyebrow: 'ADVERTISER WORKSPACE',
    featuresTitle: 'Task ও Campaign পরিচালনার টুলস',
    featuresDescription: 'বিদ্যমান Advertiser Workspace ব্যবহার করে কাজ প্রকাশ করুন, Submission Review করুন এবং Campaign ও Account Activity অনুসরণ করুন।',
    advertiserFeatures: [
      { title: 'সহজে Task প্রকাশ', description: 'Title, নির্দেশনা, Category, Link এবং Proof Requirement দিয়ে Task তৈরি করুন।' },
      { title: 'নির্ধারিত Campaign Budget', description: 'প্রতি Worker-এর Reward ও Worker সংখ্যা ঠিক করুন; প্রকাশের আগে মোট Charge দেখুন।' },
      { title: 'Worker Submission পরিচালনা', description: 'একই Workspace-এ Worker-দের Submission ও বর্তমান Review Status দেখুন।' },
      { title: 'Proof Review', description: 'Screenshot বা Text Evidence দেখুন এবং কাজ Approve করুন অথবা কারণসহ সংশোধন চান।' },
      { title: 'Campaign Progress অনুসরণ', description: 'Campaign Status, পূরণ হওয়া Worker Place এবং Submission-এর ফলাফল দেখুন।' },
      { title: 'Advertiser Dashboard', description: 'Advertiser Area থেকে প্রকাশিত Campaign পরিচালনা ও Review Activity দেখুন।' },
      { title: 'Wallet ও Transaction সুবিধা', description: 'বিদ্যমান Wallet ও Transaction Record থেকে Account Balance এবং Activity দেখুন।' }
    ],
    whyEyebrow: 'কেন AL WORKERS',
    whyTitle: 'Task প্রকাশ থেকে Review পর্যন্ত পরিষ্কার Workflow',
    whyDescription: 'Platform-এ Task Instruction, Submission এবং Account Activity একটি নির্দিষ্ট ব্যবস্থায় থাকে, যাতে উভয় পক্ষ প্রয়োজনীয় ধাপগুলো অনুসরণ করতে পারে।',
    whyPoints: [
      { title: 'স্পষ্ট Task Requirement', description: 'Worker কাজ শুরু করার আগেই Advertiser কী কাজ ও Proof চান তা নির্দিষ্ট করতে পারেন।' },
      { title: 'আলাদা Role Workflow', description: 'Worker Task সম্পন্ন করেন; Advertiser Campaign পরিচালনা ও Proof Review করেন।' },
      { title: 'দৃশ্যমান Account Record', description: 'নিজের Account-এ থাকা Dashboard, Wallet ও Transaction View থেকে Activity দেখুন।' }
    ]
  },
  es: {
    introTitle: 'Un mercado, dos formas claras de participar',
    introDescription: 'Tanto si quieres completar tareas en línea como publicar trabajo para otras personas, AL Workers ofrece un flujo específico para cada función.',
    workerTitle: 'Gana completando tareas en línea',
    workerDescription: 'Explora las tareas publicadas, revisa las instrucciones y la recompensa antes de empezar y envía las pruebas solicitadas para que el anunciante las revise.',
    workerCta: 'Crear una cuenta de trabajador',
    workerSteps: [
      { title: 'Crea una cuenta', description: 'Regístrate con tu correo y completa la verificación de cuenta requerida por la plataforma.' },
      { title: 'Explora las tareas disponibles', description: 'Consulta el mercado y compara instrucciones, requisitos y recompensas publicadas.' },
      { title: 'Elige una tarea', description: 'Selecciona una tarea cuyas instrucciones y requisitos puedas cumplir.' },
      { title: 'Completa el trabajo solicitado', description: 'Sigue las instrucciones del anunciante y realiza la actividad en línea solicitada.' },
      { title: 'Envía las pruebas', description: 'Envía la captura de pantalla o la evidencia escrita solicitada en el formulario de la tarea.' },
      { title: 'Obtén la aprobación y recibe recompensas', description: 'El anunciante revisa tus pruebas. Las recompensas de las tareas aprobadas se reflejan en la cartera de tu cuenta.' }
    ],
    advertiserTitle: 'Impulsa tu campaña con AL Workers',
    advertiserDescription: 'Convierte una tarea bien descrita en una campaña gestionada. Define la recompensa y la cantidad de trabajadores, y revisa las pruebas enviadas desde tu espacio de anunciante.',
    advertiserCta: 'Publicar una tarea',
    advertiserSteps: [
      { title: 'Crea una cuenta de anunciante', description: 'Regístrate o inicia sesión en AL Workers para acceder al proceso de publicación de tareas.' },
      { title: 'Publica una tarea', description: 'Describe el trabajo, añade enlaces y explica exactamente qué deben hacer los trabajadores.' },
      { title: 'Define la recompensa y el presupuesto', description: 'Elige la recompensa por trabajador y la cantidad de trabajadores. La pantalla de publicación muestra el total de la campaña y la comisión aplicable.' },
      { title: 'Recibe los envíos', description: 'Sigue las entregas de los trabajadores y las pruebas adjuntas a cada tarea.' },
      { title: 'Revisa las pruebas', description: 'Comprueba capturas o pruebas de texto, aprueba el trabajo terminado o solicita correcciones con un motivo.' },
      { title: 'Gestiona tu campaña', description: 'Consulta el estado de la campaña, los envíos de trabajadores y los resultados de revisión desde el panel del anunciante.' }
    ],
    featuresEyebrow: 'ESPACIO DEL ANUNCIANTE',
    featuresTitle: 'Herramientas para gestionar tareas y campañas',
    featuresDescription: 'Utiliza el espacio de anunciante existente para publicar trabajo, revisar envíos y seguir la actividad de la campaña y de la cuenta.',
    advertiserFeatures: [
      { title: 'Publicación sencilla de tareas', description: 'Crea una tarea con título, instrucciones, categoría, enlaces y requisitos de prueba.' },
      { title: 'Presupuesto de campaña definido', description: 'Establece la recompensa por trabajador y la cantidad de trabajadores; consulta el cargo total antes de publicar.' },
      { title: 'Gestión de envíos de trabajadores', description: 'Consulta los envíos de los trabajadores y su estado de revisión actual en un solo espacio.' },
      { title: 'Revisión de pruebas', description: 'Inspecciona capturas o pruebas de texto y aprueba el trabajo o solicita una corrección con un motivo.' },
      { title: 'Seguimiento del progreso', description: 'Sigue el estado de la campaña, las plazas de trabajadores cubiertas y los resultados de los envíos.' },
      { title: 'Panel del anunciante', description: 'Gestiona las campañas publicadas y consulta la actividad de revisión desde el área de anunciante.' },
      { title: 'Cartera e historial de transacciones', description: 'Accede a la cartera y a los registros de transacciones existentes para revisar el saldo y la actividad.' }
    ],
    whyEyebrow: 'POR QUÉ AL WORKERS',
    whyTitle: 'Un proceso más claro desde la publicación hasta la revisión',
    whyDescription: 'La plataforma organiza las instrucciones, los envíos y la actividad de la cuenta para que ambas partes puedan seguir los pasos relevantes.',
    whyPoints: [
      { title: 'Requisitos claros', description: 'Los anunciantes pueden especificar el trabajo y las pruebas esperadas antes de que los trabajadores empiecen.' },
      { title: 'Flujos separados por función', description: 'Los trabajadores se centran en completar tareas; los anunciantes, en gestionar campañas y revisar pruebas.' },
      { title: 'Registros visibles de la cuenta', description: 'Consulta la actividad disponible en el panel, la cartera y el historial de transacciones.' }
    ]
  },
  hi: {
    introTitle: 'एक मार्केटप्लेस, भाग लेने के दो स्पष्ट तरीके',
    introDescription: 'आप ऑनलाइन कार्य पूरा करना चाहते हों या दूसरों के लिए काम प्रकाशित करना चाहते हों, AL Workers दोनों भूमिकाओं के लिए अलग कार्यप्रवाह देता है।',
    workerTitle: 'ऑनलाइन कार्य पूरे करके कमाएँ',
    workerDescription: 'सूचीबद्ध कार्य देखें, शुरू करने से पहले निर्देश और पुरस्कार समझें, फिर विज्ञापनदाता की समीक्षा के लिए आवश्यक प्रमाण भेजें।',
    workerCta: 'कर्मचारी खाता बनाएँ',
    workerSteps: [
      { title: 'खाता बनाएँ', description: 'अपने ईमेल से पंजीकरण करें और प्लेटफ़ॉर्म द्वारा आवश्यक खाता सत्यापन पूरा करें।' },
      { title: 'उपलब्ध कार्य देखें', description: 'मार्केटप्लेस ब्राउज़ करें और निर्देश, आवश्यकताएँ तथा दिए गए पुरस्कार देखें।' },
      { title: 'एक कार्य चुनें', description: 'ऐसा कार्य चुनें जिसकी शर्तें और निर्देश आप पूरे कर सकते हैं।' },
      { title: 'अनुरोधित काम पूरा करें', description: 'विज्ञापनदाता के निर्देशों का पालन करके माँगी गई ऑनलाइन गतिविधि पूरी करें।' },
      { title: 'प्रमाण जमा करें', description: 'कार्य सबमिशन फ़ॉर्म में माँगा गया स्क्रीनशॉट या लिखित प्रमाण भेजें।' },
      { title: 'स्वीकृति पाएँ और पुरस्कार प्राप्त करें', description: 'विज्ञापनदाता आपके प्रमाण की समीक्षा करता है। स्वीकृत कार्यों का पुरस्कार आपके खाते के वॉलेट में दिखता है।' }
    ],
    advertiserTitle: 'AL Workers के साथ अपना अभियान आगे बढ़ाएँ',
    advertiserDescription: 'स्पष्ट रूप से बताए गए कार्य को एक व्यवस्थित अभियान में बदलें। पुरस्कार और कर्मचारियों की संख्या तय करें, फिर अपने विज्ञापनदाता वर्कस्पेस से भेजे गए प्रमाण की समीक्षा करें।',
    advertiserCta: 'कार्य प्रकाशित करें',
    advertiserSteps: [
      { title: 'विज्ञापनदाता खाता बनाएँ', description: 'कार्य प्रकाशित करने की प्रक्रिया के लिए AL Workers पर पंजीकरण करें या लॉगिन करें।' },
      { title: 'कार्य प्रकाशित करें', description: 'काम का विवरण लिखें, लिंक जोड़ें और कर्मचारियों को क्या करना है यह स्पष्ट बताएँ।' },
      { title: 'पुरस्कार और बजट तय करें', description: 'प्रति कर्मचारी पुरस्कार और कर्मचारियों की संख्या चुनें। पोस्टिंग स्क्रीन अभियान का कुल शुल्क और लागू प्लेटफ़ॉर्म शुल्क दिखाती है।' },
      { title: 'सबमिशन प्राप्त करें', description: 'कर्मचारियों के सबमिशन और हर कार्य के साथ भेजे गए प्रमाण देखें।' },
      { title: 'प्रमाण की समीक्षा करें', description: 'स्क्रीनशॉट या टेक्स्ट प्रमाण जाँचें, पूरा काम स्वीकृत करें या कारण सहित सुधार माँगें।' },
      { title: 'अपना अभियान प्रबंधित करें', description: 'विज्ञापनदाता डैशबोर्ड से अभियान की स्थिति, सबमिशन और समीक्षा के परिणाम देखें।' }
    ],
    featuresEyebrow: 'विज्ञापनदाता वर्कस्पेस',
    featuresTitle: 'कार्य और अभियान प्रबंधित करने के टूल',
    featuresDescription: 'मौजूदा विज्ञापनदाता वर्कस्पेस से काम प्रकाशित करें, सबमिशन की समीक्षा करें और अभियान तथा खाते की गतिविधि देखें।',
    advertiserFeatures: [
      { title: 'आसान कार्य प्रकाशन', description: 'शीर्षक, निर्देश, श्रेणी, लिंक और प्रमाण की आवश्यकताओं के साथ कार्य बनाएँ।' },
      { title: 'निर्धारित अभियान बजट', description: 'प्रति कर्मचारी पुरस्कार और कर्मचारियों की संख्या तय करें; प्रकाशित करने से पहले कुल शुल्क देखें।' },
      { title: 'कर्मचारी सबमिशन प्रबंधन', description: 'एक ही वर्कस्पेस में कर्मचारियों के सबमिशन और उनकी वर्तमान समीक्षा स्थिति देखें।' },
      { title: 'प्रमाण की समीक्षा', description: 'स्क्रीनशॉट या टेक्स्ट प्रमाण देखें और काम स्वीकृत करें या कारण सहित सुधार माँगें।' },
      { title: 'अभियान की प्रगति', description: 'अभियान की स्थिति, भरे गए कर्मचारी स्थान और सबमिशन के नतीजे देखें।' },
      { title: 'विज्ञापनदाता डैशबोर्ड', description: 'विज्ञापनदाता क्षेत्र से प्रकाशित अभियानों और समीक्षा गतिविधि का प्रबंधन करें।' },
      { title: 'वॉलेट और लेनदेन सुविधाएँ', description: 'खाते का शेष और गतिविधि देखने के लिए मौजूदा वॉलेट तथा लेनदेन रिकॉर्ड खोलें।' }
    ],
    whyEyebrow: 'AL WORKERS क्यों',
    whyTitle: 'प्रकाशन से समीक्षा तक एक स्पष्ट प्रक्रिया',
    whyDescription: 'प्लेटफ़ॉर्म कार्य निर्देशों, सबमिशन और खाता गतिविधि को व्यवस्थित रखता है, ताकि दोनों पक्ष अपने ज़रूरी चरणों को देख सकें।',
    whyPoints: [
      { title: 'स्पष्ट कार्य आवश्यकताएँ', description: 'कर्मचारियों के शुरू करने से पहले विज्ञापनदाता काम और अपेक्षित प्रमाण बता सकते हैं।' },
      { title: 'अलग भूमिका प्रक्रियाएँ', description: 'कर्मचारी कार्य पूरा करते हैं; विज्ञापनदाता अभियान सँभालते और प्रमाण देखते हैं।' },
      { title: 'खाते के रिकॉर्ड दिखाई देते हैं', description: 'अपने खाते में उपलब्ध डैशबोर्ड, वॉलेट और लेनदेन दृश्यों से गतिविधि देखें।' }
    ]
  },
  id: {
    introTitle: 'Satu marketplace, dua cara berpartisipasi yang jelas',
    introDescription: 'Baik Anda ingin menyelesaikan tugas online maupun menerbitkan pekerjaan untuk orang lain, AL Workers menyediakan alur khusus untuk setiap peran.',
    workerTitle: 'Dapatkan reward dengan menyelesaikan tugas online',
    workerDescription: 'Jelajahi tugas yang tersedia, pahami instruksi dan reward sebelum mulai, lalu kirim bukti yang diminta untuk ditinjau pengiklan.',
    workerCta: 'Buat akun pekerja',
    workerSteps: [
      { title: 'Buat akun', description: 'Daftar menggunakan email dan selesaikan verifikasi akun yang diwajibkan platform.' },
      { title: 'Jelajahi tugas tersedia', description: 'Telusuri marketplace dan bandingkan instruksi, persyaratan, serta reward yang tercantum.' },
      { title: 'Pilih tugas', description: 'Pilih tugas dengan instruksi dan persyaratan yang dapat Anda penuhi.' },
      { title: 'Selesaikan pekerjaan yang diminta', description: 'Ikuti instruksi pengiklan dan selesaikan aktivitas online yang diminta.' },
      { title: 'Kirim bukti', description: 'Kirim tangkapan layar atau bukti tertulis yang diminta melalui formulir tugas.' },
      { title: 'Dapatkan persetujuan dan reward', description: 'Pengiklan meninjau bukti Anda. Reward tugas yang disetujui tercatat di dompet akun Anda.' }
    ],
    advertiserTitle: 'Kembangkan kampanye Anda bersama AL Workers',
    advertiserDescription: 'Ubah deskripsi tugas yang jelas menjadi kampanye yang terkelola. Tentukan reward dan jumlah pekerja, lalu tinjau bukti yang dikirim melalui ruang kerja pengiklan.',
    advertiserCta: 'Posting Tugas',
    advertiserSteps: [
      { title: 'Buat akun pengiklan', description: 'Daftar atau masuk ke akun AL Workers untuk menggunakan alur penerbitan tugas.' },
      { title: 'Terbitkan tugas', description: 'Jelaskan pekerjaan, tambahkan tautan, dan terangkan dengan tepat apa yang harus dilakukan pekerja.' },
      { title: 'Atur reward dan anggaran', description: 'Pilih reward per pekerja dan jumlah pekerja. Layar posting menampilkan total kampanye dan biaya platform yang berlaku.' },
      { title: 'Terima kiriman', description: 'Pantau kiriman pekerja dan bukti yang dilampirkan pada setiap tugas.' },
      { title: 'Tinjau bukti', description: 'Periksa tangkapan layar atau bukti teks, setujui pekerjaan selesai, atau minta perbaikan beserta alasannya.' },
      { title: 'Kelola kampanye Anda', description: 'Ikuti status kampanye, kiriman pekerja, dan hasil peninjauan dari dasbor pengiklan.' }
    ],
    featuresEyebrow: 'RUANG KERJA PENGIKLAN',
    featuresTitle: 'Alat untuk mengelola tugas dan kampanye',
    featuresDescription: 'Gunakan ruang kerja pengiklan yang tersedia untuk menerbitkan pekerjaan, meninjau kiriman, dan memantau aktivitas kampanye serta akun.',
    advertiserFeatures: [
      { title: 'Penerbitan tugas yang mudah', description: 'Buat tugas dengan judul, instruksi, kategori, tautan, dan persyaratan bukti.' },
      { title: 'Anggaran kampanye yang jelas', description: 'Tentukan reward per pekerja dan jumlah pekerja; lihat total biaya sebelum menerbitkan.' },
      { title: 'Pengelolaan kiriman pekerja', description: 'Lihat kiriman pekerja dan status peninjauan saat ini dalam satu ruang kerja.' },
      { title: 'Peninjauan bukti', description: 'Periksa bukti tangkapan layar atau teks dan setujui pekerjaan atau minta perbaikan dengan alasan.' },
      { title: 'Pelacakan progres kampanye', description: 'Pantau status kampanye, slot pekerja yang terisi, dan hasil kiriman.' },
      { title: 'Dasbor pengiklan', description: 'Kelola kampanye yang diterbitkan dan tinjau aktivitas dari area pengiklan.' },
      { title: 'Fitur dompet dan transaksi', description: 'Akses dompet dan catatan transaksi yang tersedia untuk melihat saldo serta aktivitas akun.' }
    ],
    whyEyebrow: 'MENGAPA AL WORKERS',
    whyTitle: 'Alur yang lebih jelas dari penerbitan hingga peninjauan',
    whyDescription: 'Platform menyusun instruksi tugas, kiriman, dan aktivitas akun agar kedua pihak dapat mengikuti langkah yang relevan.',
    whyPoints: [
      { title: 'Persyaratan tugas yang jelas', description: 'Pengiklan dapat menjelaskan pekerjaan dan bukti yang diperlukan sebelum pekerja mulai.' },
      { title: 'Alur terpisah untuk setiap peran', description: 'Pekerja berfokus menyelesaikan tugas; pengiklan mengelola kampanye dan meninjau bukti.' },
      { title: 'Catatan akun yang terlihat', description: 'Gunakan dasbor, dompet, dan riwayat transaksi yang tersedia di akun Anda.' }
    ]
  },
  pt: {
    introTitle: 'Um marketplace, duas formas claras de participar',
    introDescription: 'Seja para concluir tarefas online ou publicar trabalhos para outras pessoas, a AL Workers oferece um fluxo próprio para cada função.',
    workerTitle: 'Ganhe ao concluir tarefas online',
    workerDescription: 'Explore as tarefas publicadas, confira as instruções e a recompensa antes de começar e envie os comprovantes solicitados para análise do anunciante.',
    workerCta: 'Criar conta de trabalhador',
    workerSteps: [
      { title: 'Crie uma conta', description: 'Cadastre-se com seu e-mail e conclua a verificação exigida pela plataforma.' },
      { title: 'Explore as tarefas disponíveis', description: 'Navegue pelo marketplace e compare instruções, requisitos e recompensas anunciadas.' },
      { title: 'Escolha uma tarefa', description: 'Selecione uma tarefa cujas instruções e requisitos você consiga cumprir.' },
      { title: 'Conclua o trabalho solicitado', description: 'Siga as instruções do anunciante e realize a atividade online solicitada.' },
      { title: 'Envie os comprovantes', description: 'Envie a captura de tela ou a evidência escrita solicitada no formulário da tarefa.' },
      { title: 'Seja aprovado e receba recompensas', description: 'O anunciante analisa seus comprovantes. As recompensas das tarefas aprovadas aparecem na carteira da sua conta.' }
    ],
    advertiserTitle: 'Impulsione sua campanha com a AL Workers',
    advertiserDescription: 'Transforme uma tarefa bem descrita em uma campanha gerenciada. Defina a recompensa e a quantidade de trabalhadores e analise os comprovantes enviados no espaço do anunciante.',
    advertiserCta: 'Publicar uma tarefa',
    advertiserSteps: [
      { title: 'Crie uma conta de anunciante', description: 'Cadastre-se ou entre na sua conta AL Workers para acessar o fluxo de publicação de tarefas.' },
      { title: 'Publique uma tarefa', description: 'Descreva o trabalho, adicione links e explique exatamente o que os trabalhadores devem fazer.' },
      { title: 'Defina recompensa e orçamento', description: 'Escolha a recompensa por trabalhador e a quantidade de trabalhadores. A tela de publicação mostra o total da campanha e a taxa aplicável.' },
      { title: 'Receba submissões', description: 'Acompanhe os envios dos trabalhadores e os comprovantes anexados a cada tarefa.' },
      { title: 'Analise os comprovantes', description: 'Confira capturas de tela ou provas em texto, aprove o trabalho concluído ou solicite correções com um motivo.' },
      { title: 'Gerencie sua campanha', description: 'Acompanhe o status da campanha, os envios e os resultados das análises no painel do anunciante.' }
    ],
    featuresEyebrow: 'ESPAÇO DO ANUNCIANTE',
    featuresTitle: 'Ferramentas para gerenciar tarefas e campanhas',
    featuresDescription: 'Use o espaço do anunciante existente para publicar trabalhos, analisar envios e acompanhar a atividade da campanha e da conta.',
    advertiserFeatures: [
      { title: 'Publicação fácil de tarefas', description: 'Crie tarefas com título, instruções, categoria, links e requisitos de comprovação.' },
      { title: 'Orçamento de campanha definido', description: 'Defina a recompensa por trabalhador e a quantidade de trabalhadores; confira o total antes de publicar.' },
      { title: 'Gestão de envios dos trabalhadores', description: 'Veja os envios dos trabalhadores e o status atual de análise em um só espaço.' },
      { title: 'Análise de comprovantes', description: 'Confira capturas ou provas em texto e aprove o trabalho ou solicite correções com um motivo.' },
      { title: 'Acompanhamento da campanha', description: 'Acompanhe o status, as vagas preenchidas e os resultados dos envios.' },
      { title: 'Painel do anunciante', description: 'Gerencie campanhas publicadas e consulte a atividade de análise na área do anunciante.' },
      { title: 'Carteira e transações', description: 'Acesse a carteira e os registros de transações existentes para consultar saldo e atividade.' }
    ],
    whyEyebrow: 'POR QUE AL WORKERS',
    whyTitle: 'Um fluxo mais claro da publicação até a análise',
    whyDescription: 'A plataforma organiza instruções, envios e atividade da conta para que ambos os lados acompanhem as etapas relevantes.',
    whyPoints: [
      { title: 'Requisitos de tarefa claros', description: 'Os anunciantes podem especificar o trabalho e os comprovantes esperados antes do início.' },
      { title: 'Fluxos separados por função', description: 'Trabalhadores se concentram nas tarefas; anunciantes gerenciam campanhas e analisam comprovantes.' },
      { title: 'Registros visíveis da conta', description: 'Consulte as informações disponíveis no painel, na carteira e no histórico de transações.' }
    ]
  },
  ru: {
    introTitle: 'Одна площадка — два понятных способа участия',
    introDescription: 'Хотите выполнять онлайн-задания или публиковать работу для других? AL Workers предлагает отдельный процесс для каждой роли.',
    workerTitle: 'Получайте вознаграждение за выполнение онлайн-заданий',
    workerDescription: 'Изучайте опубликованные задания, проверяйте инструкции и вознаграждение до начала, затем отправляйте запрошенные подтверждения рекламодателю.',
    workerCta: 'Создать аккаунт исполнителя',
    workerSteps: [
      { title: 'Создайте аккаунт', description: 'Зарегистрируйтесь с помощью электронной почты и пройдите необходимую проверку аккаунта.' },
      { title: 'Изучите доступные задания', description: 'Просматривайте площадку и сравнивайте инструкции, требования и указанные вознаграждения.' },
      { title: 'Выберите задание', description: 'Выберите задание, требования и инструкции которого вы можете выполнить.' },
      { title: 'Выполните необходимую работу', description: 'Следуйте инструкциям рекламодателя и выполните запрошенную онлайн-активность.' },
      { title: 'Отправьте подтверждение', description: 'Отправьте снимок экрана или текстовое подтверждение через форму задания.' },
      { title: 'Получите одобрение и вознаграждение', description: 'Рекламодатель проверяет ваши подтверждения. Вознаграждение за одобренное задание отображается в кошельке аккаунта.' }
    ],
    advertiserTitle: 'Развивайте кампанию вместе с AL Workers',
    advertiserDescription: 'Превратите понятное описание работы в управляемую кампанию. Укажите вознаграждение и количество исполнителей, а затем проверяйте подтверждения в рабочем пространстве рекламодателя.',
    advertiserCta: 'Опубликовать задание',
    advertiserSteps: [
      { title: 'Создайте аккаунт рекламодателя', description: 'Зарегистрируйтесь или войдите в AL Workers, чтобы открыть процесс публикации заданий.' },
      { title: 'Опубликуйте задание', description: 'Опишите работу, добавьте ссылки и точно укажите, что должны сделать исполнители.' },
      { title: 'Укажите вознаграждение и бюджет', description: 'Выберите вознаграждение за одного исполнителя и их количество. На экране публикации отображаются общая сумма кампании и применимая комиссия.' },
      { title: 'Получайте отправленные работы', description: 'Отслеживайте отправки исполнителей и подтверждения, приложенные к каждому заданию.' },
      { title: 'Проверяйте подтверждения', description: 'Проверяйте снимки экрана или текстовые доказательства, одобряйте выполненную работу либо запрашивайте исправления с указанием причины.' },
      { title: 'Управляйте кампанией', description: 'Отслеживайте статус кампании, отправки исполнителей и результаты проверки на панели рекламодателя.' }
    ],
    featuresEyebrow: 'РАБОЧЕЕ ПРОСТРАНСТВО РЕКЛАМОДАТЕЛЯ',
    featuresTitle: 'Инструменты для управления заданиями и кампаниями',
    featuresDescription: 'Используйте существующее рабочее пространство рекламодателя для публикации заданий, проверки отправок и отслеживания активности кампании и аккаунта.',
    advertiserFeatures: [
      { title: 'Простая публикация заданий', description: 'Создавайте задания с названием, инструкциями, категорией, ссылками и требованиями к подтверждению.' },
      { title: 'Определённый бюджет кампании', description: 'Укажите вознаграждение за исполнителя и их количество; проверьте общую сумму перед публикацией.' },
      { title: 'Управление отправками исполнителей', description: 'Просматривайте отправки исполнителей и текущий статус проверки в одном пространстве.' },
      { title: 'Проверка подтверждений', description: 'Изучайте снимки экрана или текстовые доказательства и одобряйте работу либо запрашивайте исправления с указанием причины.' },
      { title: 'Отслеживание прогресса кампании', description: 'Следите за статусом кампании, заполненными местами и результатами отправок.' },
      { title: 'Панель рекламодателя', description: 'Управляйте опубликованными кампаниями и проверяйте активность в разделе рекламодателя.' },
      { title: 'Кошелёк и транзакции', description: 'Открывайте существующий кошелёк и записи транзакций, чтобы проверять баланс и активность.' }
    ],
    whyEyebrow: 'ПОЧЕМУ AL WORKERS',
    whyTitle: 'Понятный процесс от публикации до проверки',
    whyDescription: 'Платформа упорядочивает инструкции, отправки и активность аккаунта, чтобы обе стороны могли следить за нужными этапами.',
    whyPoints: [
      { title: 'Понятные требования к заданиям', description: 'Рекламодатели могут заранее указать работу и ожидаемые подтверждения.' },
      { title: 'Отдельные процессы для ролей', description: 'Исполнители выполняют задания, а рекламодатели управляют кампаниями и проверяют подтверждения.' },
      { title: 'Доступные записи аккаунта', description: 'Просматривайте сведения, доступные в панели, кошельке и истории транзакций.' }
    ]
  }
};
