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
  | "team.manage";

/** Default permissions per role. Organisations can override these in role_permissions. */
export const DEFAULT_ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: [],
  owner: ["inbox.read", "inbox.reply", "inbox.assign", "cs.configure", "knowledge.manage", "finance.read", "finance.approve", "billing.manage", "team.manage"],
  manager: ["inbox.read", "inbox.reply", "inbox.assign", "cs.configure", "knowledge.manage", "finance.read"],
  employee: ["inbox.read"],
  cs_agent: ["inbox.read", "inbox.reply"],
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
