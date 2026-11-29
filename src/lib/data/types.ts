export type Role = "super_admin" | "owner" | "manager" | "employee" | "cs_agent" | "accountant";

export type Permission =
  | "inbox.read"
  | "inbox.reply"
  | "inbox.assign"
  | "cs.configure"
  | "knowledge.manage"
  | "finance.read"
  | "finance.approve"
  | "billing.manage"
  | "team.manage"
  | "sales.read"
  | "sales.manage"
  | "approvals.decide";

/** Default permissions per role. Organisations can override these in role_permissions. */
export const DEFAULT_ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: [],
  owner: ["inbox.read", "inbox.reply", "inbox.assign", "cs.configure", "knowledge.manage", "finance.read", "finance.approve", "billing.manage", "team.manage", "sales.read", "sales.manage", "approvals.decide"],
  manager: ["inbox.read", "inbox.reply", "inbox.assign", "cs.configure", "knowledge.manage", "finance.read", "sales.read", "sales.manage", "approvals.decide"],
  employee: ["inbox.read", "sales.read"],
  cs_agent: ["inbox.read", "inbox.reply", "sales.read"],
  accountant: ["finance.read", "finance.approve"],
};

export type Channel = "web" | "whatsapp" | "instagram" | "email";
export type ConversationStatus = "active_ai" | "waiting_human" | "active_human" | "resolved";
export type Priority = "low" | "normal" | "high";
export type Sender = "customer" | "ai" | "agent" | "system";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  widgetKey: string; // public identifier used by the chat widget
  country: string;
  defaultLocale: "ar" | "en";
}

export interface Member {
  userId: string;
  orgId: string;
  role: Role;
  displayName: string;
  email: string;
}

export interface CsSettings {
  orgId: string;
  agentName: string;
  personality: string;
  languages: ("ar" | "en")[];
  welcomeMessage: { ar: string; en: string };
  workingHours: string;
  escalationKeywords: string[];
  responseInstructions: string;
}

export interface Customer {
  id: string;
  orgId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  visitorToken: string; // opaque token kept by the widget in the browser
}

export interface Conversation {
  id: string;
  orgId: string;
  customerId: string;
  channel: Channel;
  status: ConversationStatus;
  priority: Priority;
  assignedTo: string | null;
  intent: string | null;
  summary: string | null;
  unreadForAgents: number;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  orgId: string;
  conversationId: string;
  sender: Sender;
  authorId: string | null;
  body: string;
  sources: string[];
  createdAt: string;
}

export interface KnowledgeChunk {
  id: string;
  orgId: string;
  documentId: string;
  documentTitle: string;
  content: string;
}

export type DocumentStatus = "processing" | "ready" | "failed";

export interface KnowledgeDocument {
  id: string;
  orgId: string;
  title: string;
  mimeType: string;
  status: DocumentStatus;
  approved: boolean; // only approved, ready documents are used to answer customers
  sizeBytes: number;
  chunkCount: number;
  error: string | null;
  createdAt: string;
}

export type IntegrationChannel = "web" | "whatsapp" | "instagram" | "email";
export type IntegrationStatus = "not_connected" | "sandbox" | "live" | "error";

export interface Integration {
  orgId: string;
  channel: IntegrationChannel;
  status: IntegrationStatus;
  externalId: string | null; // e.g. WhatsApp phone number id, used to route incoming webhooks
  config: Record<string, string>; // non-secret display settings
  secret: string | null; // encrypted credentials (AES-256-GCM), never sent to the browser
  lastError: string | null;
  updatedAt: string;
}

export interface AuditEntry {
  userId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before?: unknown;
  after?: unknown;
}

export type EmployeeKind = "customer_service" | "accountant" | "sales" | "hr" | "receptionist" | "procurement" | "inventory" | "marketing";

export interface Plan { id: string; name: string; maxAiEmployees: number }
export interface HiredEmployee { kind: EmployeeKind; enabled: boolean; displayName: string }

export type ApprovalStatus = "pending" | "approved" | "rejected";
export interface Approval {
  id: string; orgId: string; employee: EmployeeKind; kind: string; title: string;
  payload: Record<string, unknown>; status: ApprovalStatus; result: string | null;
  decidedBy: string | null; decidedAt: string | null; createdAt: string;
}

export type OpportunityStage = "new" | "qualified" | "quote_sent" | "negotiation" | "won" | "lost";
export const STAGES: OpportunityStage[] = ["new", "qualified", "quote_sent", "negotiation", "won", "lost"];
export interface Opportunity {
  id: string; orgId: string; customerId: string; conversationId: string | null;
  title: string; value: number; currency: string; stage: OpportunityStage; source: "web" | "whatsapp" | "manual" | string;
  ownerId: string | null; score: number; scoreReason: string | null;
  nextAction: string | null; nextActionAt: string | null; lostReason: string | null;
  closedAt: string | null; lastActivityAt: string; createdAt: string; updatedAt: string;
}
export interface OpportunityActivity {
  id: string; orgId: string; opportunityId: string; kind: "note" | "stage" | "ai" | "message" | "quote" | "system";
  authorType: "user" | "ai" | "system"; authorId: string | null; body: string; createdAt: string;
}
export interface QuoteLine { description: string; quantity: number; unitPrice: number }
export interface Quote {
  id: string; orgId: string; opportunityId: string; number: string; status: "draft" | "sent" | "accepted" | "declined";
  currency: string; lines: QuoteLine[]; taxLabel: string | null; taxRate: number | null;
  subtotal: number; tax: number; total: number; validUntil: string | null; notes: string | null;
  createdBy: string | null; sentAt: string | null; createdAt: string;
}
export interface TaxSettings { orgId: string; enabled: boolean; label: string; rate: number | null }

export interface ActivityEntry {
  id: string;
  orgId: string;
  actor: string; // user id, or the AI employee name
  actorType: "user" | "ai" | "system";
  action: string;
  targetType: string;
  targetId: string | null;
  createdAt: string;
}
