import type { SupabaseClient } from "@supabase/supabase-js";
import type { Repo } from "./repo";
import type { ActivityEntry, Conversation, CsSettings, Customer, KnowledgeChunk, Member, Message, Organization } from "./types";
import { lexicalScore, normalize, tokens } from "../cs/text";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const org = (r: Row): Organization => ({ id: r.id, name: r.name, slug: r.slug, widgetKey: r.widget_key, country: r.country, defaultLocale: r.default_locale });
const customer = (r: Row): Customer => ({ id: r.id, orgId: r.org_id, name: r.name, email: r.email, phone: r.phone, visitorToken: r.visitor_token });
const conversation = (r: Row): Conversation => ({
  id: r.id, orgId: r.org_id, customerId: r.customer_id, channel: r.channel, status: r.status, priority: r.priority, assignedTo: r.assigned_to,
  intent: r.intent, summary: r.summary, unreadForAgents: r.unread_for_agents, createdAt: r.created_at, updatedAt: r.updated_at,
});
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
    const d = check(await this.db.from("integrations").select("channel, status").eq("org_id", orgId), "loading integrations");
    return (d ?? []) as { channel: string; status: "not_connected" | "sandbox" | "live" | "error" }[];
  }

  async logActivity(orgId: string, e: Omit<ActivityEntry, "id" | "orgId" | "createdAt">) {
    check(await this.db.from("activity_logs").insert({ org_id: orgId, actor: e.actor, actor_type: e.actorType, action: e.action, target_type: e.targetType, target_id: e.targetId }), "writing activity log");
  }
  async listActivity(orgId: string, limit = 50) {
    const d = check(await this.db.from("activity_logs").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(limit), "loading activity");
    return (d ?? []).map((r: Row) => ({ id: String(r.id), orgId: r.org_id, actor: r.actor, actorType: r.actor_type, action: r.action, targetType: r.target_type, targetId: r.target_id, createdAt: r.created_at }));
  }
}
