import type { SupabaseClient } from "@supabase/supabase-js";
import type { Repo } from "./repo";
import type { ActivityEntry, AuditEntry, Conversation, CsSettings, Customer, Integration, IntegrationChannel, KnowledgeChunk, KnowledgeDocument, Member, Message, Organization } from "./types";
import { lexicalScore, normalize, tokens } from "../cs/text";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const org = (r: Row): Organization => ({ id: r.id, name: r.name, slug: r.slug, widgetKey: r.widget_key, country: r.country, defaultLocale: r.default_locale });
const customer = (r: Row): Customer => ({ id: r.id, orgId: r.org_id, name: r.name, email: r.email, phone: r.phone, visitorToken: r.visitor_token });
const conversation = (r: Row): Conversation => ({
  id: r.id, orgId: r.org_id, customerId: r.customer_id, channel: r.channel, status: r.status, priority: r.priority, assignedTo: r.assigned_to,
  intent: r.intent, summary: r.summary, unreadForAgents: r.unread_for_agents, createdAt: r.created_at, updatedAt: r.updated_at,
});
const document = (r: Row): KnowledgeDocument => ({ id: r.id, orgId: r.org_id, title: r.title, mimeType: r.mime_type ?? "", status: r.status, approved: r.approved, sizeBytes: Number(r.size_bytes ?? 0), chunkCount: r.chunk_count ?? 0, error: r.error ?? null, createdAt: r.created_at });
const integration = (r: Row): Integration => ({ orgId: r.org_id, channel: r.channel, status: r.status, externalId: r.external_id ?? null, config: r.config ?? {}, secret: r.secret ?? null, lastError: r.last_error ?? null, updatedAt: r.updated_at });
const message = (r: Row): Message => ({ id: r.id, orgId: r.org_id, conversationId: r.conversation_id, sender: r.sender, authorId: r.author_id, body: r.body, sources: r.sources ?? [], createdAt: r.created_at });

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Database error while ${what}: ${res.error.message}`);
  return res.data;
}

/**
 * Production repository. Runs on the server with the service role key, so it
 * bypasses RLS: every query therefore filters on org_id explicitly. Signed-in
 * dashboard reads can alternatively use a user-scoped client where RLS applies.
 */
export class SupabaseRepo implements Repo {
  constructor(private db: SupabaseClient) {}

  async getOrgByWidgetKey(widgetKey: string) {
    const d = check(await this.db.from("organizations").select("*").eq("widget_key", widgetKey).maybeSingle(), "loading workspace");
    return d ? org(d) : null;
  }
  async getOrg(orgId: string) {
    const d = check(await this.db.from("organizations").select("*").eq("id", orgId).maybeSingle(), "loading organisation");
    return d ? org(d) : null;
  }
  async getMember(userId: string): Promise<Member | null> {
    const d = check(await this.db.from("memberships").select("org_id, user_id, role, profiles(display_name, email)").eq("user_id", userId).limit(1).maybeSingle(), "loading membership");
    if (!d) return null;
    const p = (d as Row).profiles ?? {};
    return { userId: d.user_id, orgId: d.org_id, role: d.role, displayName: p.display_name ?? "", email: p.email ?? "" };
  }
  async listMembers(orgId: string): Promise<Member[]> {
    const d = check(await this.db.from("memberships").select("org_id, user_id, role, profiles(display_name, email)").eq("org_id", orgId), "listing team");
    return (d ?? []).map((r: Row) => ({ userId: r.user_id, orgId: r.org_id, role: r.role, displayName: r.profiles?.display_name ?? "", email: r.profiles?.email ?? "" }));
  }
  async getCsSettings(orgId: string): Promise<CsSettings> {
    let d = check(await this.db.from("cs_settings").select("*").eq("org_id", orgId).maybeSingle(), "loading agent settings");
    if (!d) d = check(await this.db.from("cs_settings").insert({ org_id: orgId }).select("*").single(), "creating agent settings");
    return {
      orgId, agentName: d.agent_name, personality: d.personality, languages: d.languages, workingHours: d.working_hours,
      welcomeMessage: { en: d.welcome_en, ar: d.welcome_ar }, escalationKeywords: d.escalation_keywords, responseInstructions: d.response_instructions,
    };
  }

  async findCustomerByToken(orgId: string, visitorToken: string) {
    const d = check(await this.db.from("customers").select("*").eq("org_id", orgId).eq("visitor_token", visitorToken).maybeSingle(), "finding customer");
    return d ? customer(d) : null;
  }
  async createCustomer(orgId: string, data: { visitorToken: string; name?: string | null; email?: string | null; phone?: string | null }) {
    const d = check(await this.db.from("customers").insert({ org_id: orgId, visitor_token: data.visitorToken, name: data.name ?? null, email: data.email ?? null, phone: data.phone ?? null }).select("*").single(), "creating customer");
    return customer(d);
  }
  async updateCustomer(orgId: string, customerId: string, data: Partial<Pick<Customer, "name" | "email" | "phone">>) {
    check(await this.db.from("customers").update(data).eq("org_id", orgId).eq("id", customerId), "updating customer");
  }
  async getCustomer(orgId: string, customerId: string) {
    const d = check(await this.db.from("customers").select("*").eq("org_id", orgId).eq("id", customerId).maybeSingle(), "loading customer");
    return d ? customer(d) : null;
  }

  async getOpenConversationForCustomer(orgId: string, customerId: string) {
    const d = check(await this.db.from("conversations").select("*").eq("org_id", orgId).eq("customer_id", customerId).neq("status", "resolved").order("updated_at", { ascending: false }).limit(1).maybeSingle(), "loading conversation");
    return d ? conversation(d) : null;
  }
  async getLatestConversationForCustomer(orgId: string, customerId: string) {
    const d = check(await this.db.from("conversations").select("*").eq("org_id", orgId).eq("customer_id", customerId).order("updated_at", { ascending: false }).limit(1).maybeSingle(), "loading conversation");
    return d ? conversation(d) : null;
  }
  async createConversation(orgId: string, customerId: string, channel: Conversation["channel"]) {
    return conversation(check(await this.db.from("conversations").insert({ org_id: orgId, customer_id: customerId, channel }).select("*").single(), "creating conversation")!);
  }
  async getConversation(orgId: string, id: string) {
    const d = check(await this.db.from("conversations").select("*").eq("org_id", orgId).eq("id", id).maybeSingle(), "loading conversation");
    return d ? conversation(d) : null;
  }
  async listConversations(orgId: string, filter?: { status?: Conversation["status"]; q?: string }) {
    let q = this.db.from("conversations").select("*, customers!inner(name, email, phone)").eq("org_id", orgId).order("updated_at", { ascending: false }).limit(200);
    if (filter?.status) q = q.eq("status", filter.status);
    if (filter?.q) {
      const term = filter.q.replace(/[%,()]/g, "");
      q = q.or(`name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`, { referencedTable: "customers" });
    }
    return (check(await q, "listing conversations") ?? []).map(conversation);
  }
  async updateConversation(orgId: string, id: string, patch: Partial<Conversation>) {
    const row: Row = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.priority !== undefined) row.priority = patch.priority;
    if (patch.assignedTo !== undefined) row.assigned_to = patch.assignedTo;
    if (patch.intent !== undefined) row.intent = patch.intent;
    if (patch.summary !== undefined) row.summary = patch.summary;
    if (patch.unreadForAgents !== undefined) row.unread_for_agents = patch.unreadForAgents;
    return conversation(check(await this.db.from("conversations").update(row).eq("org_id", orgId).eq("id", id).select("*").single(), "updating conversation")!);
  }

  async addMessage(orgId: string, conversationId: string, msg: { sender: Message["sender"]; authorId?: string | null; body: string; sources?: string[] }) {
    const d = check(await this.db.from("messages").insert({ org_id: orgId, conversation_id: conversationId, sender: msg.sender, author_id: msg.authorId ?? null, body: msg.body, sources: msg.sources ?? [] }).select("*").single(), "saving message");
    if (msg.sender === "customer") await this.db.rpc("increment_unread", { p_org: orgId, p_conversation: conversationId });
    else await this.db.from("conversations").update({ updated_at: new Date().toISOString() }).eq("org_id", orgId).eq("id", conversationId);
    return message(d);
  }
  async listMessages(orgId: string, conversationId: string, limit = 200) {
    const d = check(await this.db.from("messages").select("*").eq("org_id", orgId).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(limit), "loading messages");
    return (d ?? []).reverse().map(message);
  }

  async searchKnowledge(orgId: string, query: string, limit: number) {
    const terms = tokens(query);
    if (!terms.length) return [];
    const d = check(await this.db.rpc("match_knowledge", { p_org: orgId, p_terms: terms, p_limit: 10 }), "searching knowledge base");
    // Re-score with the same lexical measure used everywhere so the confidence threshold means the same thing.
    return (d ?? [])
      .map((r: Row) => {
        const chunk: KnowledgeChunk = { id: r.chunk_id, orgId, documentId: r.document_id, documentTitle: r.title, content: r.content };
        return { chunk, score: lexicalScore(normalize(query), r.title + " " + r.content) };
      })
      .sort((a: { score: number }, b: { score: number }) => b.score - a.score)
      .slice(0, limit);
  }

  async listIntegrations(orgId: string) {
    const d = check(await this.db.from("integrations").select("*").eq("org_id", orgId), "loading integrations");
    return (d ?? []).map(integration);
  }
  async getIntegration(orgId: string, channel: IntegrationChannel) {
    const d = check(await this.db.from("integrations").select("*").eq("org_id", orgId).eq("channel", channel).maybeSingle(), "loading integration");
    return d ? integration(d) : null;
  }
  async upsertIntegration(orgId: string, channel: IntegrationChannel, patch: Partial<Omit<Integration, "orgId" | "channel" | "updatedAt">>) {
    const row: Row = { org_id: orgId, channel, updated_at: new Date().toISOString() };
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.externalId !== undefined) row.external_id = patch.externalId;
    if (patch.config !== undefined) row.config = patch.config;
    if (patch.secret !== undefined) row.secret = patch.secret;
    if (patch.lastError !== undefined) row.last_error = patch.lastError;
    return integration(check(await this.db.from("integrations").upsert(row, { onConflict: "org_id,channel" }).select("*").single(), "saving integration")!);
  }
  async findIntegrationByExternalId(channel: IntegrationChannel, externalId: string) {
    const d = check(await this.db.from("integrations").select("*").eq("channel", channel).eq("external_id", externalId).maybeSingle(), "routing webhook");
    return d ? integration(d) : null;
  }
  async audit(orgId: string, e: AuditEntry) {
    check(await this.db.from("audit_logs").insert({ org_id: orgId, user_id: e.userId, action: e.action, entity: e.entity, entity_id: e.entityId, before: e.before ?? null, after: e.after ?? null }), "writing audit log");
  }

  async listDocuments(orgId: string) {
    const d = check(await this.db.from("knowledge_documents").select("*").eq("org_id", orgId).order("created_at", { ascending: false }), "listing documents");
    return (d ?? []).map(document);
  }
  async getDocument(orgId: string, id: string) {
    const d = check(await this.db.from("knowledge_documents").select("*").eq("org_id", orgId).eq("id", id).maybeSingle(), "loading document");
    return d ? document(d) : null;
  }
  async createDocument(orgId: string, data: { title: string; mimeType: string; sizeBytes: number; uploadedBy: string }) {
    return document(check(await this.db.from("knowledge_documents").insert({ org_id: orgId, title: data.title, mime_type: data.mimeType, size_bytes: data.sizeBytes, uploaded_by: data.uploadedBy, status: "processing", approved: false }).select("*").single(), "creating document")!);
  }
  async storeOriginal(orgId: string, documentId: string, filename: string, bytes: Uint8Array, mimeType: string) {
    const path = `${orgId}/${documentId}/${filename.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await this.db.storage.from("knowledge").upload(path, bytes, { contentType: mimeType, upsert: true });
    if (error) throw new Error(`Couldn't store the original file: ${error.message}`);
    check(await this.db.from("knowledge_documents").update({ storage_path: path }).eq("org_id", orgId).eq("id", documentId), "saving file location");
  }
  async addChunks(orgId: string, documentId: string, chunks: string[]) {
    if (!chunks.length) return;
    check(await this.db.from("knowledge_chunks").insert(chunks.map((content) => ({ org_id: orgId, document_id: documentId, content, search_text: normalize(content) }))), "saving document text");
  }
  async updateDocument(orgId: string, id: string, patch: Partial<Pick<KnowledgeDocument, "status" | "approved" | "chunkCount" | "error">>) {
    const row: Row = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.approved !== undefined) row.approved = patch.approved;
    if (patch.chunkCount !== undefined) row.chunk_count = patch.chunkCount;
    if (patch.error !== undefined) row.error = patch.error;
    return document(check(await this.db.from("knowledge_documents").update(row).eq("org_id", orgId).eq("id", id).select("*").single(), "updating document")!);
  }
  async deleteDocument(orgId: string, id: string) {
    const d = check(await this.db.from("knowledge_documents").select("storage_path").eq("org_id", orgId).eq("id", id).maybeSingle(), "loading document");
    if (d?.storage_path) await this.db.storage.from("knowledge").remove([d.storage_path]);
    check(await this.db.from("knowledge_documents").delete().eq("org_id", orgId).eq("id", id), "deleting document"); // chunks cascade
  }

  async updateCsSettings(orgId: string, s: Omit<CsSettings, "orgId">) {
    check(await this.db.from("cs_settings").update({
      agent_name: s.agentName, personality: s.personality, languages: s.languages, welcome_en: s.welcomeMessage.en, welcome_ar: s.welcomeMessage.ar,
      working_hours: s.workingHours, escalation_keywords: s.escalationKeywords, response_instructions: s.responseInstructions, updated_at: new Date().toISOString(),
    }).eq("org_id", orgId), "saving agent settings");
    return this.getCsSettings(orgId);
  }

  async logActivity(orgId: string, e: Omit<ActivityEntry, "id" | "orgId" | "createdAt">) {
    check(await this.db.from("activity_logs").insert({ org_id: orgId, actor: e.actor, actor_type: e.actorType, action: e.action, target_type: e.targetType, target_id: e.targetId }), "writing activity log");
  }
  async listActivity(orgId: string, limit = 50) {
    const d = check(await this.db.from("activity_logs").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(limit), "loading activity");
    return (d ?? []).map((r: Row) => ({ id: String(r.id), orgId: r.org_id, actor: r.actor, actorType: r.actor_type, action: r.action, targetType: r.target_type, targetId: r.target_id, createdAt: r.created_at }));
  }
}
