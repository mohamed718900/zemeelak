import { describe, it, expect, beforeEach } from "vitest";
import { createHmac } from "crypto";
import { MemoryRepo } from "@/lib/data/memory-repo";
import { DEMO } from "@/lib/data/seed";
import { MockProvider } from "@/lib/ai/mock";
import { contextFor, agentReply, listInbox } from "@/lib/cs/inbox";
import { handleCustomerMessage } from "@/lib/cs/engine";
import { uploadDocument, setApproval, removeDocument, listDocuments } from "@/lib/knowledge/service";
import { chunkText, extractText, parseCsv } from "@/lib/knowledge/extract";
import { saveSettings } from "@/lib/cs/settings";
import { encrypt, decrypt } from "@/lib/security/crypto";
import { connectWhatsApp, disconnect, listChannels } from "@/lib/channels/service";
import { parseWebhook, verifySignature } from "@/lib/channels/whatsapp";
import { processWhatsAppWebhook } from "@/lib/channels/webhook";
import { AppError } from "@/lib/errors";
import { makeDocx, makePdf, makeXlsx } from "./fixtures";

process.env.DEMO_MODE = "true"; // throwaway encryption key for tests

let repo: MemoryRepo;
const owner = () => contextFor(repo.members.find((m) => m.userId === DEMO.ownerA)!);
const agent = () => contextFor(repo.members.find((m) => m.userId === DEMO.agentA)!);
const otherOwner = () => contextFor(repo.members.find((m) => m.userId === DEMO.ownerB)!);
const ask = (text: string, token = "visitor_token_stage2_aaaa") => handleCustomerMessage({ repo, provider: new MockProvider() }, { widgetKey: DEMO.widgetA, visitorToken: token, text });
const file = (name: string, bytes: Uint8Array | string, type = "") => ({ name, type, bytes: typeof bytes === "string" ? new Uint8Array(Buffer.from(bytes)) : bytes });

async function expectStatus(p: Promise<unknown>, status: number, msg?: RegExp) {
  try { await p; } catch (e) {
    expect(e).toBeInstanceOf(AppError); expect((e as AppError).status).toBe(status);
    if (msg) expect((e as Error).message).toMatch(msg);
    return;
  }
  throw new Error("expected an error");
}

beforeEach(() => { repo = new MemoryRepo(); });

describe("reading documents", () => {
  it("reads PDF, Word, Excel, CSV and text files", async () => {
    expect(await extractText(makePdf("Delivery to Aswan takes 4 working days."), "policy.pdf")).toMatch(/Aswan takes 4/);
    expect(await extractText(await makeDocx(["Gift wrapping costs EGP 50."]), "extras.docx")).toMatch(/Gift wrapping costs EGP 50/);
    const x = await extractText(await makeXlsx([["Product", "Price"], ["Cold brew 1L", "EGP 320"]]), "prices.xlsx");
    expect(x).toMatch(/Product: Cold brew 1L, Price: EGP 320/);
    expect(await extractText(new Uint8Array(Buffer.from('Product,Price\n"Mocha, large",EGP 140\n')), "menu.csv")).toMatch(/Product: Mocha, large, Price: EGP 140/);
    expect(await extractText(new Uint8Array(Buffer.from("مواعيد الفرع من ١٠ صباحًا")), "notes.txt")).toMatch(/مواعيد/);
  });

  it("rejects unsupported and disguised files", async () => {
    await expectStatus(extractText(new Uint8Array([1, 2, 3]), "virus.exe"), 400);
    await expectStatus(extractText(new Uint8Array(Buffer.from("not really a pdf")), "fake.pdf"), 400, /valid PDF/);
    await expectStatus(extractText(new Uint8Array(Buffer.from("not a zip")), "fake.docx"), 400, /valid Word/);
  });

  it("splits long text into overlapping chunks and parses quoted CSV", () => {
    const long = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} about coffee.`).join(" ");
    const chunks = chunkText(long, 300, 60);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.length <= 360)).toBe(true);
    expect(parseCsv('a,"b ""q"", c"\n1,2')).toEqual([["a", 'b "q", c'], ["1", "2"]]);
  });
});

describe("knowledge base", () => {
  it("an uploaded document is not used until it is approved, then answers customers", async () => {
    const doc = await uploadDocument(repo, owner(), file("Corporate gifts.pdf", makePdf("Corporate gifting boxes start at EGP 1,500 for 10 boxes.")));
    expect(doc.status).toBe("ready");
    expect(doc.approved).toBe(false);
    expect((await ask("Do you have corporate gifting boxes?")).messages[1].body).toMatch(/rather not guess/);

    await setApproval(repo, owner(), doc.id, { approved: true });
    const res = await ask("Do you have corporate gifting boxes?", "visitor_token_stage2_bbbb");
    expect(res.messages[1].body).toMatch(/1,500/);
    expect(res.messages[1].sources).toContain("Corporate gifts.pdf");

    await setApproval(repo, owner(), doc.id, { approved: false });
    expect((await ask("Do you have corporate gifting boxes?", "visitor_token_stage2_cccc")).messages[1].body).toMatch(/rather not guess/);
    expect(repo.audits.filter((a) => a.action.startsWith("knowledge."))).toHaveLength(2);
  });

  it("deleting a document removes its text from answers", async () => {
    await removeDocument(repo, owner(), "doc-delivery");
    const res = await ask("Do you deliver to Alexandria?");
    expect(res.messages[1].sources ?? []).not.toContain("Delivery policy.pdf");
  });

  it("a file with no readable text is marked failed with an explanation", async () => {
    await expectStatus(uploadDocument(repo, owner(), file("scan.pdf", makePdf(""))), 400, /No readable text/);
    const docs = await listDocuments(repo, owner());
    expect(docs.find((d) => d.title === "scan.pdf")?.status).toBe("failed");
  });

  it("can't approve a failed document", async () => {
    await uploadDocument(repo, owner(), file("scan.pdf", makePdf(""))).catch(() => {});
    const failed = (await listDocuments(repo, owner())).find((d) => d.title === "scan.pdf")!;
    await expectStatus(setApproval(repo, owner(), failed.id, { approved: true }), 400);
  });

  it("validates size, type and emptiness", async () => {
    await expectStatus(uploadDocument(repo, owner(), file("big.txt", new Uint8Array(10 * 1024 * 1024 + 1))), 400, /10 MB/);
    await expectStatus(uploadDocument(repo, owner(), file("photo.jpg", "xx")), 400, /Unsupported/);
    await expectStatus(uploadDocument(repo, owner(), file("empty.txt", "")), 400, /empty/);
  });

  it("only people allowed to manage knowledge can upload, approve or delete", async () => {
    await expectStatus(uploadDocument(repo, agent(), file("a.txt", "hello world")), 403);
    await expectStatus(setApproval(repo, agent(), "doc-delivery", { approved: false }), 403);
    await expectStatus(removeDocument(repo, agent(), "doc-delivery"), 403);
  });

  it("another business can't see, approve or delete our documents", async () => {
    expect((await listDocuments(repo, otherOwner())).some((d) => d.id === "doc-delivery")).toBe(false);
    await expectStatus(setApproval(repo, otherOwner(), "doc-delivery", { approved: false }), 404);
    await expectStatus(removeDocument(repo, otherOwner(), "doc-delivery"), 404);
  });
});

describe("agent settings", () => {
  const base = () => ({
    agentName: "Salma", personality: "Cheerful and quick", languages: ["ar", "en"], welcomeMessage: { ar: "أهلًا بيك", en: "Welcome" },
    workingHours: "Daily 9am to 9pm", escalationKeywords: ["voucher", "Voucher", "قسيمة"], responseInstructions: "Prices in EGP.",
  });

  it("saves new settings, removes duplicate handover words and records an audit entry", async () => {
    const s = await saveSettings(repo, owner(), base());
    expect(s.agentName).toBe("Salma");
    expect(s.escalationKeywords).toEqual(["voucher", "قسيمة"]);
    expect(repo.audits.at(-1)?.action).toBe("cs_settings.updated");
    const res = await ask("Can I use my voucher?");
    expect(res.handedOver).toBe(true);
  });

  it("rejects invalid settings with a clear message", async () => {
    await expectStatus(saveSettings(repo, owner(), { ...base(), agentName: "" }), 400, /Agent name is required/);
    await expectStatus(saveSettings(repo, owner(), { ...base(), languages: [] }), 400, /at least one language/);
    await expectStatus(saveSettings(repo, owner(), { ...base(), responseInstructions: "x".repeat(1501) }), 400, /too long/);
  });

  it("agents can't change settings", async () => {
    await expectStatus(saveSettings(repo, agent(), base()), 403);
  });
});

describe("encryption of channel credentials", () => {
  it("round-trips, uses a fresh IV each time, and detects tampering", () => {
    const a = encrypt("EAAG-secret-token"), b = encrypt("EAAG-secret-token");
    expect(a).not.toBe(b);
    expect(decrypt(a)).toBe("EAAG-secret-token");
    const parts = a.split(".");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decrypt(parts.join("."))).toThrow();
  });
});

describe("WhatsApp", () => {
  const creds = { phoneNumberId: "109876543210", wabaId: "204060801234", accessToken: "EAAGtesttoken0123456789abcdef" };
  type Call = { url: string; init?: RequestInit };
  function fakeMeta(opts: { fail?: string } = {}) {
    const calls: Call[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (opts.fail) return new Response(JSON.stringify({ error: { message: opts.fail } }), { status: 400 });
      if (url.includes("?fields=")) return new Response(JSON.stringify({ display_phone_number: "+20 10 1234 5678", verified_name: "Bayt Al Qahwa" }));
      if (url.endsWith("/subscribed_apps")) return new Response(JSON.stringify({ success: true }));
      if (url.endsWith("/messages")) return new Response(JSON.stringify({ messages: [{ id: "wamid.out" }] }));
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
    return { f, calls };
  }
  const inbound = (text: string, id = "wamid.in." + Math.random(), phoneNumberId = creds.phoneNumberId) => ({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneNumberId }, contacts: [{ wa_id: "201001234567", profile: { name: "Omar" } }], messages: [{ id, from: "201001234567", type: "text", text: { body: text } }] } }] }],
  });

  it("connects after Meta confirms the number, stores the token encrypted, and never exposes it", async () => {
    const { f, calls } = fakeMeta();
    const view = await connectWhatsApp(repo, owner(), creds, f);
    expect(view.status).toBe("live");
    expect(view.config.displayPhone).toBe("+20 10 1234 5678");
    expect(JSON.stringify(view)).not.toContain(creds.accessToken);
    expect(calls.map((c) => c.url)).toEqual([expect.stringContaining(`/${creds.phoneNumberId}?fields=`), expect.stringContaining(`/${creds.wabaId}/subscribed_apps`)]);
    const stored = await repo.getIntegration(DEMO.orgA, "whatsapp");
    expect(stored?.secret).toBeTruthy();
    expect(stored?.secret).not.toContain(creds.accessToken);
    expect(JSON.stringify(await listChannels(repo, owner()))).not.toContain("secret");
  });

  it("shows Meta's error and marks the channel as failing when details are wrong", async () => {
    const { f } = fakeMeta({ fail: "Invalid OAuth access token" });
    await expectStatus(connectWhatsApp(repo, owner(), creds, f), 400, /Invalid OAuth access token/);
    expect((await repo.getIntegration(DEMO.orgA, "whatsapp"))?.status).toBe("error");
  });

  it("validates the form and permissions, and blocks a number already used by another business", async () => {
    const { f } = fakeMeta();
    await expectStatus(connectWhatsApp(repo, owner(), { ...creds, phoneNumberId: "abc" }, f), 400, /Phone number ID/);
    await expectStatus(connectWhatsApp(repo, agent(), creds, f), 403);
    await connectWhatsApp(repo, owner(), creds, f);
    await expectStatus(connectWhatsApp(repo, otherOwner(), creds, f), 400, /another Zemeelak account/);
  });

  it("checks Meta's webhook signature", () => {
    const body = JSON.stringify(inbound("hi"));
    const sig = "sha256=" + createHmac("sha256", "app-secret").update(body).digest("hex");
    expect(verifySignature(body, sig, "app-secret")).toBe(true);
    expect(verifySignature(body, sig, "other-secret")).toBe(false);
    expect(verifySignature(body + " ", sig, "app-secret")).toBe(false);
    expect(verifySignature(body, null, "app-secret")).toBe(false);
  });

  it("ignores delivery receipts and reads text messages", () => {
    expect(parseWebhook({ entry: [{ changes: [{ value: { metadata: { phone_number_id: "1" }, statuses: [{ id: "x", status: "read" }] } }] }] })).toEqual([]);
    expect(parseWebhook(inbound("Hello"))[0]).toMatchObject({ from: "201001234567", name: "Omar", text: "Hello", kind: "text" });
  });

  it("answers a WhatsApp customer from the knowledge base and sends the reply back", async () => {
    const { f, calls } = fakeMeta();
    await connectWhatsApp(repo, owner(), creds, f);
    calls.length = 0;
    const r = await processWhatsAppWebhook({ repo, provider: new MockProvider(), fetch: f }, inbound("How much is the decaf?"));
    expect(r[0].outcome).toBe("answered");
    const sent = calls.find((c) => c.url.endsWith("/messages"))!;
    const payload = JSON.parse(String(sent.init!.body));
    expect(payload.to).toBe("201001234567");
    expect(payload.text.body).toMatch(/780/);
    const inbox = await listInbox(repo, owner());
    expect(inbox[0]).toMatchObject({ channel: "whatsapp", customer: { name: "Omar", phone: "+201001234567" } });
  });

  it("hands over on request, sends the confirmation on WhatsApp, and delivers the agent's reply", async () => {
    const { f, calls } = fakeMeta();
    await connectWhatsApp(repo, owner(), creds, f);
    calls.length = 0;
    await processWhatsAppWebhook({ repo, provider: new MockProvider(), fetch: f }, inbound("عايز أكلم حد من الموظفين"));
    expect(JSON.parse(String(calls.at(-1)!.init!.body)).text.body).toMatch(/المرجع/);
    const conv = (await listInbox(repo, owner()))[0];
    const { delivery } = await agentReply(repo, owner(), conv.id, { text: "أهلًا يا عمر، أنا كريم. أقدر أساعدك إزاي؟" }, f);
    expect(delivery.ok).toBe(true);
    expect(JSON.parse(String(calls.at(-1)!.init!.body)).text.body).toMatch(/كريم/);
  });

  it("ignores duplicates and numbers that aren't connected", async () => {
    const { f } = fakeMeta();
    await connectWhatsApp(repo, owner(), creds, f);
    const msg = inbound("Do you deliver to Alexandria?", "wamid.same");
    expect((await processWhatsAppWebhook({ repo, provider: new MockProvider(), fetch: f }, msg))[0].outcome).toBe("answered");
    expect((await processWhatsAppWebhook({ repo, provider: new MockProvider(), fetch: f }, msg))[0].outcome).toBe("duplicate");
    expect((await processWhatsAppWebhook({ repo, provider: new MockProvider(), fetch: f }, inbound("hi", undefined, "999999999")))[0].outcome).toBe("number not connected");
  });

  it("tells the agent when a reply couldn't be delivered, and after disconnecting nothing is sent", async () => {
    const ok = fakeMeta();
    await connectWhatsApp(repo, owner(), creds, ok.f);
    await processWhatsAppWebhook({ repo, provider: new MockProvider(), fetch: ok.f }, inbound("عايز أكلم حد من الموظفين"));
    const conv = (await listInbox(repo, owner()))[0];
    const bad = fakeMeta({ fail: "Re-engagement message: more than 24 hours have passed" });
    const r1 = await agentReply(repo, owner(), conv.id, { text: "Hello?" }, bad.f);
    expect(r1.delivery).toMatchObject({ ok: false });
    expect((r1.delivery as { error: string }).error).toMatch(/24 hours/);
    await disconnect(repo, owner(), "whatsapp");
    const r2 = await agentReply(repo, owner(), conv.id, { text: "Hello again" }, ok.f);
    expect(r2.delivery).toMatchObject({ ok: false });
  });
});
