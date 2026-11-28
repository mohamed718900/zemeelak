import { randomUUID } from "crypto";
import type { Repo } from "./repo";
import type { ActivityEntry, AuditEntry, Conversation, CsSettings, Customer, Integration, IntegrationChannel, KnowledgeChunk, KnowledgeDocument, Member, Message, Organization } from "./types";
import { lexicalScore } from "../cs/text";
import { seedDemo } from "./seed";

/**
 * In-memory repository used ONLY when DEMO_MODE=true and Supabase is not configured.
 * Data lives for the life of the server process. Every query filters by orgId,
 * mirroring the row level security rules in the database.
 */
export class MemoryRepo implements Repo {
  orgs: Organization[] = [];
  members: Member[] = [];
  settings: CsSettings[] = [];
  customers: Customer[] = [];
  conversations: Conversation[] = [];
  messages: Message[] = [];
  chunks: KnowledgeChunk[] = [];
  activity: ActivityEntry[] = [];
  documents: KnowledgeDocument[] = [];
  integrations: Integration[] = [];
  audits: (AuditEntry & { orgId: string; createdAt: string })[] = [];

  constructor(seed = true) {
    if (seed) seedDemo(this);
    for (const o of this.orgs) this.ensureIntegrations(o.id);
  }

  private ensureIntegrations(orgId: string) {
    const t = new Date().toISOString();
    for (const channel of ["web", "whatsapp", "instagram", "email"] as IntegrationChannel[]) {
      if (!this.integrations.some((i) => i.orgId === orgId && i.channel === channel))
        this.integrations.push({ orgId, channel, status: channel === "web" ? "live" : "not_connected", externalId: null, config: {}, secret: null, lastError: null, updatedAt: t });
    }
  }

  private now() { return new Date().toISOString(); }

  async getOrgByWidgetKey(widgetKey: string) { return this.orgs.find((o) => o.widgetKey === widgetKey) ?? null; }
  async getOrg(orgId: string) { return this.orgs.find((o) => o.id === orgId) ?? null; }
  async getMember(userId: string) { return this.members.find((m) => m.userId === userId) ?? null; }
  async listMembers(orgId: string) { return this.members.filter((m) => m.orgId === orgId); }

  async getCsSettings(orgId: string) {
    const s = this.settings.find((x) => x.orgId === orgId);
    if (!s) throw new Error("Customer service settings missing for organisation");
    return s;
  }

  async findCustomerByToken(orgId: string, visitorToken: string) {
    return this.customers.find((c) => c.orgId === orgId && c.visitorToken === visitorToken) ?? null;
  }
  async createCustomer(orgId: string, data: { visitorToken: string; name?: string | null; email?: string | null; phone?: string | null }) {
    const c: Customer = { id: randomUUID(), orgId, visitorToken: data.visitorToken, name: data.name ?? null, email: data.email ?? null, phone: data.phone ?? null };
    this.customers.push(c);
    return c;
  }
  async updateCustomer(orgId: string, customerId: string, data: Partial<Pick<Customer, "name" | "email" | "phone">>) {
    const c = this.customers.find((x) => x.orgId === orgId && x.id === customerId);
    if (c) Object.assign(c, data);
  }
  async getCustomer(orgId: string, customerId: string) {
    return this.customers.find((c) => c.orgId === orgId && c.id === customerId) ?? null;
  }

  async getOpenConversationForCustomer(orgId: string, customerId: string) {
    return this.conversations.filter((c) => c.orgId === orgId && c.customerId === customerId && c.status !== "resolved")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  }
  async getLatestConversationForCustomer(orgId: string, customerId: string) {
    return this.conversations.filter((c) => c.orgId === orgId && c.customerId === customerId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  }
  async createConversation(orgId: string, customerId: string, channel: Conversation["channel"]) {
    const t = this.now();
    const c: Conversation = { id: randomUUID(), orgId, customerId, channel, status: "active_ai", priority: "normal", assignedTo: null, intent: null, summary: null, unreadForAgents: 0, createdAt: t, updatedAt: t };
    this.conversations.push(c);
    return c;
  }
  async getConversation(orgId: string, id: string) {
    return this.conversations.find((c) => c.orgId === orgId && c.id === id) ?? null;
  }
  async listConversations(orgId: string, filter?: { status?: Conversation["status"]; q?: string }) {
    let list = this.conversations.filter((c) => c.orgId === orgId);
    if (filter?.status) list = list.filter((c) => c.status === filter.status);
    if (filter?.q) {
      const q = filter.q.toLowerCase();
      list = list.filter((c) => {
        const cust = this.customers.find((x) => x.id === c.customerId);
        const text = [cust?.name, cust?.email, cust?.phone, ...this.messages.filter((m) => m.conversationId === c.id).map((m) => m.body)].join(" ").toLowerCase();
        return text.includes(q);
      });
    }
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async updateConversation(orgId: string, id: string, patch: Partial<Conversation>) {
    const c = this.conversations.find((x) => x.orgId === orgId && x.id === id);
    if (!c) throw new Error("Conversation not found");
    Object.assign(c, patch, { updatedAt: this.now() });
    return c;
  }

  async addMessage(orgId: string, conversationId: string, msg: { sender: Message["sender"]; authorId?: string | null; body: string; sources?: string[] }) {
    const conv = await this.getConversation(orgId, conversationId);
    if (!conv) throw new Error("Conversation not found");
    const m: Message = { id: randomUUID(), orgId, conversationId, sender: msg.sender, authorId: msg.authorId ?? null, body: msg.body, sources: msg.sources ?? [], createdAt: this.now() };
    this.messages.push(m);
    conv.updatedAt = m.createdAt;
    if (msg.sender === "customer") conv.unreadForAgents += 1;
    return m;
  }
  async listMessages(orgId: string, conversationId: string, limit = 200) {
    return this.messages.filter((m) => m.orgId === orgId && m.conversationId === conversationId).slice(-limit);
  }

  async searchKnowledge(orgId: string, query: string, limit: number) {
    const usable = new Set(this.documents.filter((d) => d.orgId === orgId && d.approved && d.status === "ready").map((d) => d.id));
    return this.chunks
      .filter((c) => c.orgId === orgId && usable.has(c.documentId))
      .map((chunk) => ({ chunk, score: lexicalScore(query, chunk.documentTitle + " " + chunk.content) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async listIntegrations(orgId: string) {
    return this.integrations.filter((i) => i.orgId === orgId);
  }
  async getIntegration(orgId: string, channel: IntegrationChannel) {
    return this.integrations.find((i) => i.orgId === orgId && i.channel === channel) ?? null;
  }
  async upsertIntegration(orgId: string, channel: IntegrationChannel, patch: Partial<Omit<Integration, "orgId" | "channel" | "updatedAt">>) {
    this.ensureIntegrations(orgId);
    const i = this.integrations.find((x) => x.orgId === orgId && x.channel === channel)!;
    Object.assign(i, patch, { updatedAt: this.now() });
    return i;
  }
  async findIntegrationByExternalId(channel: IntegrationChannel, externalId: string) {
    return this.integrations.find((i) => i.channel === channel && i.externalId === externalId) ?? null;
  }
  async audit(orgId: string, entry: AuditEntry) {
    this.audits.push({ ...entry, orgId, createdAt: this.now() });
  }

  async listDocuments(orgId: string) {
    return this.documents.filter((d) => d.orgId === orgId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getDocument(orgId: string, id: string) {
    return this.documents.find((d) => d.orgId === orgId && d.id === id) ?? null;
  }
  async createDocument(orgId: string, data: { title: string; mimeType: string; sizeBytes: number; uploadedBy: string }) {
    const d: KnowledgeDocument = { id: randomUUID(), orgId, title: data.title, mimeType: data.mimeType, status: "processing", approved: false, sizeBytes: data.sizeBytes, chunkCount: 0, error: null, createdAt: this.now() };
    this.documents.push(d);
    return d;
  }
  async storeOriginal() {
    // Demo mode keeps only the extracted text.
  }
  async addChunks(orgId: string, documentId: string, chunks: string[]) {
    const d = await this.getDocument(orgId, documentId);
    if (!d) throw new Error("Document not found");
    chunks.forEach((content, i) => this.chunks.push({ id: `${documentId}-${i}`, orgId, documentId, documentTitle: d.title, content }));
  }
  async updateDocument(orgId: string, id: string, patch: Partial<Pick<KnowledgeDocument, "status" | "approved" | "chunkCount" | "error">>) {
    const d = await this.getDocument(orgId, id);
    if (!d) throw new Error("Document not found");
    Object.assign(d, patch);
    return d;
  }
  async deleteDocument(orgId: string, id: string) {
    this.documents = this.documents.filter((d) => !(d.orgId === orgId && d.id === id));
    this.chunks = this.chunks.filter((c) => !(c.orgId === orgId && c.documentId === id));
  }

  async updateCsSettings(orgId: string, next: Omit<CsSettings, "orgId">) {
    const s = await this.getCsSettings(orgId);
    Object.assign(s, next);
    return s;
  }

  async logActivity(orgId: string, entry: Omit<ActivityEntry, "id" | "orgId" | "createdAt">) {
    this.activity.push({ ...entry, id: randomUUID(), orgId, createdAt: this.now() });
  }
  async listActivity(orgId: string, limit = 50) {
    return this.activity.filter((a) => a.orgId === orgId).slice(-limit).reverse();
  }
}
