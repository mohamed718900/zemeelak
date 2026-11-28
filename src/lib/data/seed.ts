import type { MemoryRepo } from "./memory-repo";

/** Sample data for DEMO MODE only. Never loaded when Supabase is configured. */
export const DEMO = {
  orgA: "00000000-0000-4000-8000-00000000000a",
  orgB: "00000000-0000-4000-8000-00000000000b",
  ownerA: "00000000-0000-4000-8000-0000000000a1",
  agentA: "00000000-0000-4000-8000-0000000000a2",
  accountantA: "00000000-0000-4000-8000-0000000000a3",
  ownerB: "00000000-0000-4000-8000-0000000000b1",
  widgetA: "ws_baytalqahwa_demo",
  widgetB: "ws_smilestudio_demo",
};

export function seedDemo(r: MemoryRepo) {
  r.orgs.push(
    { id: DEMO.orgA, name: "Bayt Al Qahwa", slug: "bayt-al-qahwa", widgetKey: DEMO.widgetA, country: "SA", defaultLocale: "ar" },
    { id: DEMO.orgB, name: "Smile Studio Dental", slug: "smile-studio", widgetKey: DEMO.widgetB, country: "SA", defaultLocale: "en" },
  );
  r.members.push(
    { userId: DEMO.ownerA, orgId: DEMO.orgA, role: "owner", displayName: "Faisal Al-Otaibi", email: "faisal@demo.baytalqahwa.sa" },
    { userId: DEMO.agentA, orgId: DEMO.orgA, role: "cs_agent", displayName: "Sara Al-Qahtani", email: "sara@demo.baytalqahwa.sa" },
    { userId: DEMO.accountantA, orgId: DEMO.orgA, role: "accountant", displayName: "Lina Haddad", email: "lina@demo.baytalqahwa.sa" },
    { userId: DEMO.ownerB, orgId: DEMO.orgB, role: "owner", displayName: "Dr. Nada Alsaleh", email: "nada@demo.smilestudio.sa" },
  );
  r.settings.push(
    {
      orgId: DEMO.orgA, agentName: "Noura", personality: "Warm, brief, polite. No slang.", languages: ["ar", "en"],
      welcomeMessage: {
        en: "Hi, I'm Noura from Bayt Al Qahwa. Ask me about orders, delivery or our coffee. I can also put you through to the team.",
        ar: "أهلًا، أنا نورة من بيت القهوة. اسألني عن الطلبات أو التوصيل أو أنواع القهوة، ويمكنني أيضًا تحويلك إلى فريقنا.",
      },
      workingHours: "Sunday to Thursday, 9am to 6pm (Riyadh)",
      escalationKeywords: ["refund", "complaint", "wrong", "broken", "damaged", "استرجاع", "استرداد", "شكوى", "خطأ", "تالف", "مكسور"],
      responseInstructions: "Mention prices in SAR. Wholesale orders over 10kg go to the owner.",
    },
    {
      orgId: DEMO.orgB, agentName: "Layla", personality: "Calm and reassuring.", languages: ["en", "ar"],
      welcomeMessage: { en: "Hello, I'm Layla from Smile Studio. How can I help?", ar: "مرحبًا، أنا ليلى من سمايل ستوديو. كيف أساعدك؟" },
      workingHours: "Saturday to Thursday, 10am to 9pm",
      escalationKeywords: ["pain", "emergency", "bleeding", "ألم", "طوارئ", "نزيف"],
      responseInstructions: "Never give medical advice. Offer to book a consultation.",
    },
  );
  const k = (orgId: string, documentId: string, documentTitle: string, content: string) =>
    r.chunks.push({ id: `${documentId}-${r.chunks.length}`, orgId, documentId, documentTitle, content });

  k(DEMO.orgA, "doc-delivery", "Delivery policy.pdf", "We deliver across Saudi Arabia. Riyadh orders arrive next working day. Jeddah, Dammam and other cities take 2 to 3 working days. Delivery is free on orders over SAR 200, otherwise delivery costs SAR 25.");
  k(DEMO.orgA, "doc-delivery", "سياسة التوصيل.pdf", "نوصل إلى جميع مناطق المملكة. تصل طلبات الرياض في يوم العمل التالي، وطلبات جدة والدمام وباقي المدن خلال يومين إلى ثلاثة أيام عمل. التوصيل مجاني للطلبات فوق 200 ريال، وإلا فرسوم التوصيل 25 ريالًا.");
  k(DEMO.orgA, "doc-catalog", "Product catalog 2026.pdf", "Ethiopian Guji, light roast, fruity, SAR 68 for 250g, good for V60 and filter. Colombian Huila, medium roast, sweet caramel notes, SAR 68 for 250g. Colombian Sugarcane Decaf, medium roast, SAR 62 for 250g, works for espresso. House espresso blend 1kg SAR 140.");
  k(DEMO.orgA, "doc-catalog", "كتالوج المنتجات 2026.pdf", "بن غوجي الإثيوبي تحميص فاتح بنكهة فاكهية، 68 ريالًا لكل 250 غرامًا، مناسب للـ V60 والتقطير. بن هويلا الكولومبي تحميص متوسط بنكهة الكراميل، 68 ريالًا. بن كولومبي منزوع الكافيين بطريقة قصب السكر، 62 ريالًا لكل 250 غرامًا، مناسب للإسبريسو.");
  k(DEMO.orgA, "doc-hours", "Store hours.docx", "The Olaya roastery is open Saturday to Thursday 7am to 11pm and Friday 4pm to 11pm. Online orders are packed Sunday to Thursday.");
  k(DEMO.orgA, "doc-returns", "Returns and replacements policy.pdf", "If we send the wrong item or grind, we replace it free. Replacements and refunds must be approved by a team member. Opened coffee cannot be returned unless the mistake was ours.");

  k(DEMO.orgB, "doc-b-prices", "Treatment prices.pdf", "Teeth cleaning SAR 350. Whitening session SAR 1,200. Consultation SAR 150, deducted from treatment if you go ahead.");
  k(DEMO.orgB, "doc-b-hours", "Clinic hours.pdf", "Smile Studio is open Saturday to Thursday 10am to 9pm. Closed on Friday.");
}
