import type {
  ActivityEntry, Conversation, ConversationStatus, CsSettings, Customer, KnowledgeChunk, Member, Message, Organization, Priority, Sender, Channel,
} from "./types";

/**
 * Every method that touches tenant data takes orgId explicitly. Implementations
 * must filter by it, and the Supabase schema enforces the same rule with RLS,
 * so a bug in one layer is still caught by the other.
 */
export interface Repo {
  getOrgByWidgetKey(widgetKey: string): Promise<Organization | null>;
  getOrg(orgId: string): Promise<Organization | null>;
  getMember(userId: string): Promise<Member | null>;
  listMembers(orgId: string): Promise<Member[]>;
  getCsSettings(orgId: string): Promise<CsSettings>;

  findCustomerByToken(orgId: string, visitorToken: string): Promise<Customer | null>;
  createCustomer(orgId: string, data: { visitorToken: string; name?: string | null; email?: string | null; phone?: string | null }): Promise<Customer>;
  updateCustomer(orgId: string, customerId: string, data: Partial<Pick<Customer, "name" | "email" | "phone">>): Promise<void>;
  getCustomer(orgId: string, customerId: string): Promise<Customer | null>;

  getOpenConversationForCustomer(orgId: string, customerId: string): Promise<Conversation | null>;
  getLatestConversationForCustomer(orgId: string, customerId: string): Promise<Conversation | null>;
  createConversation(orgId: string, customerId: string, channel: Channel): Promise<Conversation>;
  getConversation(orgId: string, conversationId: string): Promise<Conversation | null>;
  listConversations(orgId: string, filter?: { status?: ConversationStatus; q?: string }): Promise<Conversation[]>;
  updateConversation(orgId: string, conversationId: string, patch: Partial<Pick<Conversation, "status" | "priority" | "assignedTo" | "intent" | "summary" | "unreadForAgents">>): Promise<Conversation>;

  addMessage(orgId: string, conversationId: string, msg: { sender: Sender; authorId?: string | null; body: string; sources?: string[] }): Promise<Message>;
  listMessages(orgId: string, conversationId: string, limit?: number): Promise<Message[]>;

  searchKnowledge(orgId: string, query: string, limit: number): Promise<{ chunk: KnowledgeChunk; score: number }[]>;

  listIntegrations(orgId: string): Promise<{ channel: string; status: "not_connected" | "sandbox" | "live" | "error" }[]>;

  logActivity(orgId: string, entry: Omit<ActivityEntry, "id" | "orgId" | "createdAt">): Promise<void>;
  listActivity(orgId: string, limit?: number): Promise<ActivityEntry[]>;
}

export type { Priority };
