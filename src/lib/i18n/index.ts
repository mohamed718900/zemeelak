export const LOCALES = ["ar", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v);
export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

const en = {
  nav: {
    overview: "Overview", employees: "AI Employees", cs: "Customer Service", inbox: "Inbox", accounting: "Accounting", sales: "Sales", hr: "Human Resources",
    receptionist: "Receptionist", procurement: "Procurement", inventory: "Inventory", marketing: "Marketing", tasks: "Tasks and Automation",
    reports: "Reports and Analytics", integrations: "Integrations", settings: "Settings", billing: "Subscription and Billing",
  },
  managerTitle: "AI Business Manager",
  managerSoon: "Coming in stage 4. It will answer questions across all your AI employees.",
  signOut: "Sign out",
  demoBanner: "Demo mode: sample data, nothing is saved permanently, and AI replies come from a built-in test model unless an AI key is set.",
  overview: {
    greeting: "Welcome back", open: "Open conversations", waiting: "Waiting for a person", resolved: "Resolved", today: "Messages today",
    activity: "Activity log", noActivity: "Nothing has happened yet. Activity from your team and AI employees will show here.",
    channels: "Channels", openInbox: "Open inbox",
  },
  channels: { web: "Website chat", whatsapp: "WhatsApp Business", instagram: "Instagram messages", email: "Email" },
  channelStatus: { live: "Live", sandbox: "Sandbox", not_connected: "Not connected", error: "Error" },
  inbox: {
    title: "Inbox", search: "Search name, email, phone or message", all: "All", waiting_human: "Waiting", active_ai: "AI handling", active_human: "With a person", resolved: "Resolved",
    empty: "No conversations yet. They appear here as soon as a customer writes in the chat widget.", noMatch: "No conversations match this filter.",
    pick: "Choose a conversation to read it.", reply: "Write a reply…", send: "Send", sending: "Sending…", resolve: "Mark resolved", reopen: "Reopen",
    assign: "Assign to", unassigned: "Unassigned", customer: "Customer", intent: "Intent", noEmail: "No email yet", noPhone: "No phone yet",
    you: "You", ai: "AI", system: "System", loadError: "Couldn't load conversations. Retrying…", sendError: "Message not sent", ref: "Reference",
    priority: { low: "Low", normal: "Normal", high: "High" },
  },
  cs: {
    title: "Customer Service", settings: "Agent settings", name: "Name", personality: "Personality", languages: "Languages", hours: "Working hours",
    escalation: "Hands over when a message mentions", instructions: "Instructions", install: "Install the chat widget",
    installHelp: "Paste this before the closing </body> tag on every page of your website.", knowledge: "Knowledge base",
    knowledgeHelp: "The agent answers only from approved documents. Uploading and approving documents arrives in the next stage; in demo mode sample documents are loaded.",
    tryIt: "Try the widget",
  },
  stage: { title: "Not built yet", body: "This module is planned for a later development stage. Nothing here pretends to work in the meantime.", back: "Back to overview" },
  auth: {
    login: "Sign in", signup: "Create your workspace", email: "Work email", password: "Password", company: "Company name", yourName: "Your name",
    country: "Country", noAccount: "New to Zemeelak?", haveAccount: "Already have an account?", demoTitle: "Demo accounts",
    demoHelp: "Demo mode is on. Pick an account to explore. Each one sees only its own business.", demoSignup: "Sign-up creates real accounts once Supabase is connected. In demo mode, use the demo accounts instead.",
    error: "Couldn't sign you in. Check your email and password.", trial: "Starts a 14-day trial of the Professional plan.",
  },
  setup: { title: "Almost there", body: "Zemeelak needs its database keys before it can run. Add your Supabase settings to .env.local, or set DEMO_MODE=true to explore with sample data. Full steps are in README.md." },
};

type Dict = typeof en;

const ar: Dict = {
  nav: {
    overview: "نظرة عامة", employees: "الموظفون الأذكياء", cs: "خدمة العملاء", inbox: "صندوق المحادثات", accounting: "المحاسبة", sales: "المبيعات", hr: "الموارد البشرية",
    receptionist: "الاستقبال", procurement: "المشتريات", inventory: "المخزون", marketing: "التسويق", tasks: "المهام والأتمتة",
    reports: "التقارير والتحليلات", integrations: "التكاملات", settings: "الإعدادات", billing: "الاشتراك والفوترة",
  },
  managerTitle: "مدير الأعمال الذكي",
  managerSoon: "يصل في المرحلة الرابعة، وسيجيب عن أسئلتك من بيانات جميع موظفيك الأذكياء.",
  signOut: "تسجيل الخروج",
  demoBanner: "وضع العرض التجريبي: بيانات نموذجية لا تُحفظ بشكل دائم، والردود تأتي من نموذج اختبار مدمج ما لم يُضبط مفتاح ذكاء اصطناعي.",
  overview: {
    greeting: "أهلًا بعودتك", open: "محادثات مفتوحة", waiting: "بانتظار موظف", resolved: "تم حلها", today: "رسائل اليوم",
    activity: "سجل النشاط", noActivity: "لا يوجد نشاط بعد. سيظهر هنا ما يقوم به فريقك وموظفوك الأذكياء.",
    channels: "القنوات", openInbox: "افتح صندوق المحادثات",
  },
  channels: { web: "دردشة الموقع", whatsapp: "واتساب للأعمال", instagram: "رسائل إنستغرام", email: "البريد الإلكتروني" },
  channelStatus: { live: "مفعّلة", sandbox: "وضع التجربة", not_connected: "غير متصلة", error: "خطأ" },
  inbox: {
    title: "صندوق المحادثات", search: "ابحث بالاسم أو البريد أو الجوال أو نص الرسالة", all: "الكل", waiting_human: "بانتظار موظف", active_ai: "يتابعها الذكاء الاصطناعي", active_human: "مع موظف", resolved: "تم حلها",
    empty: "لا توجد محادثات بعد. ستظهر هنا فور أن يكتب عميل في نافذة الدردشة.", noMatch: "لا توجد محادثات تطابق هذا الفلتر.",
    pick: "اختر محادثة لقراءتها.", reply: "اكتب ردًا…", send: "إرسال", sending: "جارٍ الإرسال…", resolve: "تحديد كمحلولة", reopen: "إعادة فتح",
    assign: "إسناد إلى", unassigned: "غير مُسندة", customer: "العميل", intent: "الغرض", noEmail: "لا يوجد بريد بعد", noPhone: "لا يوجد جوال بعد",
    you: "أنت", ai: "الذكاء الاصطناعي", system: "النظام", loadError: "تعذّر تحميل المحادثات. نحاول مجددًا…", sendError: "لم تُرسل الرسالة", ref: "المرجع",
    priority: { low: "منخفضة", normal: "عادية", high: "عالية" },
  },
  cs: {
    title: "خدمة العملاء", settings: "إعدادات الموظف", name: "الاسم", personality: "الشخصية", languages: "اللغات", hours: "أوقات العمل",
    escalation: "يحوّل للفريق عندما تذكر الرسالة", instructions: "التعليمات", install: "تركيب نافذة الدردشة",
    installHelp: "الصق هذا الكود قبل وسم ‎</body>‎ في كل صفحات موقعك.", knowledge: "قاعدة المعرفة",
    knowledgeHelp: "يجيب الموظف من المستندات المعتمدة فقط. رفع المستندات واعتمادها يصل في المرحلة التالية، وفي وضع العرض تُحمّل مستندات نموذجية.",
    tryIt: "جرّب نافذة الدردشة",
  },
  stage: { title: "لم يُبنَ بعد", body: "هذا القسم مخطط لمرحلة تطوير لاحقة، ولا شيء هنا يتظاهر بأنه يعمل في الوقت الحالي.", back: "العودة إلى النظرة العامة" },
  auth: {
    login: "تسجيل الدخول", signup: "أنشئ مساحة عملك", email: "بريد العمل", password: "كلمة المرور", company: "اسم الشركة", yourName: "اسمك",
    country: "الدولة", noAccount: "جديد على زميلك؟", haveAccount: "لديك حساب؟", demoTitle: "حسابات العرض",
    demoHelp: "وضع العرض مفعّل. اختر حسابًا للاستكشاف، وكل حساب يرى بيانات شركته فقط.", demoSignup: "ينشئ التسجيل حسابات حقيقية بعد ربط Supabase. في وضع العرض استخدم حسابات العرض.",
    error: "تعذّر تسجيل الدخول. تحقق من البريد وكلمة المرور.", trial: "يبدأ تجربة مجانية لمدة 14 يومًا من الباقة الاحترافية.",
  },
  setup: { title: "اقتربنا", body: "يحتاج زميلك إلى مفاتيح قاعدة البيانات قبل التشغيل. أضف إعدادات Supabase إلى ملف ‎.env.local‎، أو اضبط DEMO_MODE=true للاستكشاف ببيانات نموذجية. الخطوات كاملة في README.md." },
};

export const dict = { en, ar };
export const t = (l: Locale) => dict[l];
