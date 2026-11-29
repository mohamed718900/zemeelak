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
    { id: DEMO.orgA, name: "Bayt Al Qahwa", slug: "bayt-al-qahwa", widgetKey: DEMO.widgetA, country: "EG", defaultLocale: "ar" },
    { id: DEMO.orgB, name: "Smile Studio Dental", slug: "smile-studio", widgetKey: DEMO.widgetB, country: "EG", defaultLocale: "en" },
  );
  r.members.push(
    { userId: DEMO.ownerA, orgId: DEMO.orgA, role: "owner", displayName: "Karim El-Sayed", email: "karim@demo.baytalqahwa.eg" },
    { userId: DEMO.agentA, orgId: DEMO.orgA, role: "cs_agent", displayName: "Mariam Hassan", email: "mariam@demo.baytalqahwa.eg" },
    { userId: DEMO.accountantA, orgId: DEMO.orgA, role: "accountant", displayName: "Youssef Adel", email: "youssef@demo.baytalqahwa.eg" },
    { userId: DEMO.ownerB, orgId: DEMO.orgB, role: "owner", displayName: "Dr. Nour Farouk", email: "nour@demo.smilestudio.eg" },
  );
  r.settings.push(
    {
      orgId: DEMO.orgA, agentName: "Noura", personality: "Warm, brief, polite. Friendly Egyptian tone, no slang in writing.", languages: ["ar", "en"],
      welcomeMessage: {
        en: "Hi, I'm Noura from Bayt Al Qahwa. Ask me about orders, delivery or our coffee. I can also put you through to the team.",
        ar: "أهلًا، أنا نورة من بيت القهوة. اسألني عن الطلبات أو التوصيل أو أنواع القهوة، وأقدر كمان أحوّلك لفريقنا.",
      },
      workingHours: "Saturday to Thursday, 10am to 8pm (Cairo)",
      escalationKeywords: ["refund", "complaint", "wrong", "broken", "damaged", "late", "استرجاع", "استرداد", "مرتجع", "شكوى", "غلط", "خطأ", "بايظ", "تالف", "مكسور", "اتأخر", "متأخر"],
      responseInstructions: "Mention prices in EGP. Wholesale orders over 10kg go to the owner. Cash on delivery is available.",
    },
    {
      orgId: DEMO.orgB, agentName: "Layla", personality: "Calm and reassuring.", languages: ["en", "ar"],
      welcomeMessage: { en: "Hello, I'm Layla from Smile Studio. How can I help?", ar: "أهلًا، أنا ليلى من سمايل ستوديو. أقدر أساعدك إزاي؟" },
      workingHours: "Saturday to Thursday, 12pm to 10pm (Cairo)",
      escalationKeywords: ["pain", "emergency", "bleeding", "ألم", "وجع", "طوارئ", "نزيف"],
      responseInstructions: "Never give medical advice. Offer to book a consultation.",
    },
  );
  const k = (orgId: string, documentId: string, documentTitle: string, content: string) =>
    r.chunks.push({ id: `${documentId}-${r.chunks.length}`, orgId, documentId, documentTitle, content });
  const doc = (orgId: string, id: string, title: string, mimeType: string) =>
    r.documents.push({ id, orgId, title, mimeType, status: "ready", approved: true, sizeBytes: 0, chunkCount: 0, error: null, createdAt: new Date().toISOString() });

  doc(DEMO.orgA, "doc-delivery", "Delivery policy.pdf", "application/pdf");
  doc(DEMO.orgA, "doc-delivery-ar", "سياسة التوصيل.pdf", "application/pdf");
  doc(DEMO.orgA, "doc-catalog", "Product catalog 2026.pdf", "application/pdf");
  doc(DEMO.orgA, "doc-catalog-ar", "كتالوج المنتجات 2026.pdf", "application/pdf");
  doc(DEMO.orgA, "doc-hours", "Store hours.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  doc(DEMO.orgA, "doc-returns", "Returns and replacements policy.pdf", "application/pdf");
  doc(DEMO.orgB, "doc-b-prices", "Treatment prices.pdf", "application/pdf");
  doc(DEMO.orgB, "doc-b-hours", "Clinic hours.pdf", "application/pdf");

  k(DEMO.orgA, "doc-delivery", "Delivery policy.pdf", "We deliver across Egypt. Cairo and Giza orders arrive the next working day. Alexandria and the other governorates take 2 to 3 working days. Delivery is free on orders over EGP 2,000, otherwise delivery costs EGP 75. Cash on delivery is available.");
  k(DEMO.orgA, "doc-delivery-ar", "سياسة التوصيل.pdf", "بنوصل لكل محافظات مصر. طلبات القاهرة والجيزة بتوصل في يوم العمل التالي، وطلبات الإسكندرية وباقي المحافظات خلال يومين إلى ثلاثة أيام عمل. التوصيل مجاني للطلبات فوق 2000 جنيه، وإلا فرسوم التوصيل 75 جنيه. الدفع عند الاستلام متاح.");
  k(DEMO.orgA, "doc-catalog", "Product catalog 2026.pdf", "Ethiopian Guji, light roast, fruity, EGP 850 for 250g, good for V60 and filter. Colombian Huila, medium roast, sweet caramel notes, EGP 850 for 250g. Colombian Sugarcane Decaf, medium roast, EGP 780 for 250g, works for espresso. House espresso blend 1kg EGP 1,900.");
  k(DEMO.orgA, "doc-catalog-ar", "كتالوج المنتجات 2026.pdf", "بن غوجي الإثيوبي تحميص فاتح بنكهة فاكهية، 850 جنيه لكل 250 جرام، مناسب للـ V60 والتقطير. بن هويلا الكولومبي تحميص متوسط بنكهة الكراميل، 850 جنيه. بن كولومبي منزوع الكافيين بطريقة قصب السكر، 780 جنيه لكل 250 جرام، مناسب للإسبريسو.");
  k(DEMO.orgA, "doc-hours", "Store hours.docx", "The Zamalek roastery is open Saturday to Thursday 10am to 11pm and Friday 2pm to 11pm. Online orders are packed Saturday to Thursday.");
  k(DEMO.orgA, "doc-returns", "Returns and replacements policy.pdf", "If we send the wrong item or grind, we replace it free. Replacements and refunds must be approved by a team member. Opened coffee cannot be returned unless the mistake was ours.");

  k(DEMO.orgB, "doc-b-prices", "Treatment prices.pdf", "Teeth cleaning EGP 1,200. Whitening session EGP 6,500. Consultation EGP 400, deducted from treatment if you go ahead.");
  k(DEMO.orgB, "doc-b-hours", "Clinic hours.pdf", "Smile Studio in New Cairo is open Saturday to Thursday 12pm to 10pm. Closed on Friday.");

  for (const d of r.documents) d.chunkCount = r.chunks.filter((c) => c.documentId === d.id).length;

  // AI employees: both businesses have customer service; the coffee roaster also has the Sales Manager.
  r.subscriptions[DEMO.orgA] = "professional";
  r.subscriptions[DEMO.orgB] = "starter";
  r.employees.push(
    { orgId: DEMO.orgA, kind: "customer_service", enabled: true, displayName: "Noura" },
    { orgId: DEMO.orgA, kind: "sales", enabled: true, displayName: "Sales Manager" },
    { orgId: DEMO.orgB, kind: "customer_service", enabled: true, displayName: "Layla" },
  );

  // A few sample leads so the pipeline isn't empty in the demo.
  const day = 86_400_000, iso = (daysAgo: number) => new Date(Date.now() - daysAgo * day).toISOString();
  const lead = (id: string, name: string, phone: string | null, title: string, value: number, stage: "new" | "qualified" | "quote_sent" | "negotiation" | "won" | "lost", score: number, reason: string, daysAgo: number) => {
    const cid = `10000000-0000-4000-8000-${id.padStart(12, "0")}`;
    r.customers.push({ id: cid, orgId: DEMO.orgA, name, email: null, phone, visitorToken: `manual_demo_${id}` });
    const oid = `20000000-0000-4000-8000-${id.padStart(12, "0")}`;
    r.opportunities.push({
      id: oid, orgId: DEMO.orgA, customerId: cid, conversationId: null, title, value, currency: "EGP", stage, source: "manual", ownerId: DEMO.ownerA,
      score, scoreReason: reason, nextAction: stage === "won" || stage === "lost" ? null : "Follow up", nextActionAt: stage === "won" || stage === "lost" ? null : iso(1).slice(0, 10),
      lostReason: stage === "lost" ? "Chose a cheaper supplier" : null, closedAt: stage === "won" || stage === "lost" ? iso(daysAgo) : null,
      lastActivityAt: iso(daysAgo), createdAt: iso(daysAgo + 3), updatedAt: iso(daysAgo),
    });
    r.oppActivities.push({ id: `act-${id}`, orgId: DEMO.orgA, opportunityId: oid, kind: "system", authorType: "user", authorId: DEMO.ownerA, body: "Sample lead added for the demo.", createdAt: iso(daysAgo + 3) });
  };
  lead("1", "Zamalek Bites Cafe", "+201001112233", "Monthly espresso beans, 20kg", 38000, "qualified", 75, "Customer asked about wholesale or bulk, shared a phone number.", 1);
  lead("2", "Nile Coworking", "+201224445566", "Office coffee subscription", 12000, "quote_sent", 60, "Customer asked about prices.", 9);
  lead("3", "Heliopolis Bakery", null, "House blend for 2 branches", 52000, "negotiation", 80, "Added by a team member.", 2);
  lead("4", "Maadi Gym", "+201557778899", "Cold brew for the juice bar", 9000, "won", 70, "Customer asked about prices.", 4);
}
