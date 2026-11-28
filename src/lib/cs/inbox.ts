import type { Repo } from "../data/repo";
import { DEFAULT_ROLE_PERMISSIONS, type Conversation, type Permission, type Role } from "../data/types";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { agentReplyInput, parse, patchConversationInput, uuid } from "./validate";
import { refFor } from "./engine";
import { deliver } from "../channels/service";
import type { Fetch } from "../channels/whatsapp";

export interface AuthContext {
  userId: string;
  orgId: string;
  role: Role;
  permissions: Permission[];
  displayName: string;
}

export function contextFor(member: { userId: string; orgId: string; role: Role; displayName: string }, overrides?: Permission[]): AuthContext {
  return { ...member, permissions: overrides ?? DEFAULT_ROLE_PERMISSIONS[member.role] };
}

export function requirePermission(ctx: AuthContext, p: Permission) {
  if (!ctx.permissions.includes(p)) throw new ForbiddenError();
}

async function loadConv(repo: Repo, ctx: AuthContext, id: string): Promise<Conversation> {
  parse(uuid, id);
  // Looked up inside the caller's own organisation only: another tenant's id returns 404.
  const conv = await repo.getConversation(ctx.orgId, id);
  if (!conv) throw new NotFoundError("Conversation not found");
  return conv;
}

export async function listInbox(repo: Repo, ctx: AuthContext, filter?: { status?: Conversation["status"]; q?: string }) {
  requirePermission(ctx, "inbox.read");
  const convs = await repo.listConversations(ctx.orgId, { status: filter?.status, q: filter?.q?.slice(0, 100) });
  const members = await repo.listMembers(ctx.orgId);
  return Promise.all(
    convs.map(async (c) => {
      const customer = await repo.getCustomer(ctx.orgId, c.customerId);
      const msgs = await repo.listMessages(ctx.orgId, c.id, 1);
      return {
        ...c,
        ref: refFor(c.id),
        customer: { name: customer?.name ?? null, email: customer?.email ?? null, phone: customer?.phone ?? null },
        assignee: members.find((m) => m.userId === c.assignedTo)?.displayName ?? null,
        lastMessage: msgs[0] ? { body: msgs[0].body, sender: msgs[0].sender, createdAt: msgs[0].createdAt } : null,
      };
    }),
  );
}

export async function getThread(repo: Repo, ctx: AuthContext, id: string) {
  requirePermission(ctx, "inbox.read");
  const conv = await loadConv(repo, ctx, id);
  const [messages, customer, members] = await Promise.all([
    repo.listMessages(ctx.orgId, id),
    repo.getCustomer(ctx.orgId, conv.customerId),
    repo.listMembers(ctx.orgId),
  ]);
  if (conv.unreadForAgents) await repo.updateConversation(ctx.orgId, id, { unreadForAgents: 0 });
  return {
    conversation: { ...conv, ref: refFor(conv.id), unreadForAgents: 0 },
    customer,
    messages,
    members: members.filter((m) => DEFAULT_ROLE_PERMISSIONS[m.role].includes("inbox.reply")).map((m) => ({ userId: m.userId, displayName: m.displayName })),
  };
}

export async function agentReply(repo: Repo, ctx: AuthContext, id: string, body: unknown, f?: Fetch) {
  requirePermission(ctx, "inbox.reply");
  const { text } = parse(agentReplyInput, body);
  const conv = await loadConv(repo, ctx, id);
  const msg = await repo.addMessage(ctx.orgId, id, { sender: "agent", authorId: ctx.userId, body: text });
  await repo.updateConversation(ctx.orgId, id, { status: "active_human", assignedTo: conv.assignedTo ?? ctx.userId, unreadForAgents: 0 });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} replied in ${refFor(id)}`, targetType: "conversation", targetId: id });
  const delivery = await deliver(repo, ctx.orgId, conv, text, f);
  return { message: msg, delivery };
}

export async function updateConversation(repo: Repo, ctx: AuthContext, id: string, body: unknown) {
  const patch = parse(patchConversationInput, body);
  if (patch.assignedTo !== undefined) requirePermission(ctx, "inbox.assign");
  if (patch.status !== undefined || patch.priority !== undefined) requirePermission(ctx, "inbox.reply");
  await loadConv(repo, ctx, id);
  if (patch.assignedTo) {
    const m = await repo.getMember(patch.assignedTo);
    if (!m || m.orgId !== ctx.orgId) throw new ValidationError("That person isn't in your team");
    if (!DEFAULT_ROLE_PERMISSIONS[m.role].includes("inbox.reply")) throw new ValidationError("That person can't reply to customers");
  }
  const updated = await repo.updateConversation(ctx.orgId, id, patch);
  const what = patch.status ? `marked ${refFor(id)} as ${patch.status.replace("_", " ")}` : patch.assignedTo !== undefined ? `reassigned ${refFor(id)}` : `changed priority of ${refFor(id)}`;
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} ${what}`, targetType: "conversation", targetId: id });
  return updated;
}
