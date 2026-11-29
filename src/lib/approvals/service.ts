import { z } from "zod";
import type { Repo } from "../data/repo";
import type { ApprovalStatus } from "../data/types";
import { requirePermission, type AuthContext } from "../cs/inbox";
import { parse, uuid } from "../cs/validate";
import { NotFoundError, ValidationError } from "../errors";
import { deliver } from "../channels/service";
import type { Fetch } from "../channels/whatsapp";

export async function listApprovals(repo: Repo, ctx: AuthContext, status?: string) {
  const s = (["pending", "approved", "rejected"] as ApprovalStatus[]).find((x) => x === status);
  return { approvals: await repo.listApprovals(ctx.orgId, s), canDecide: ctx.permissions.includes("approvals.decide") };
}

const decideSchema = z.object({ decision: z.enum(["approve", "reject"]), text: z.string().trim().min(1).max(1500).optional() });

/**
 * A person approves or rejects something an AI employee drafted. Approving
 * carries out the action; nothing is sent before this point.
 */
export async function decide(repo: Repo, ctx: AuthContext, id: string, body: unknown, f?: Fetch) {
  requirePermission(ctx, "approvals.decide");
  parse(uuid, id);
  const { decision, text } = parse(decideSchema, body);
  const a = await repo.getApproval(ctx.orgId, id);
  if (!a) throw new NotFoundError("Approval not found");
  if (a.status !== "pending") throw new ValidationError("This was already decided");

  if (decision === "reject") {
    const r = await repo.decideApproval(ctx.orgId, id, { status: "rejected", decidedBy: ctx.userId, result: "Rejected" });
    const oppId = (a.payload as { opportunityId?: string }).opportunityId;
    if (oppId) await repo.addOpportunityActivity(ctx.orgId, { opportunityId: oppId, kind: "system", authorType: "user", authorId: ctx.userId, body: `${ctx.displayName} rejected the drafted follow-up.` });
    return { approval: r, delivery: null };
  }

  if (a.kind === "followup.send") {
    const p = a.payload as { opportunityId: string; conversationId: string; text: string };
    const body = text ?? p.text;
    const conv = await repo.getConversation(ctx.orgId, p.conversationId);
    if (!conv) throw new ValidationError("The original chat no longer exists");
    await repo.addMessage(ctx.orgId, conv.id, { sender: "agent", authorId: ctx.userId, body });
    const delivery = await deliver(repo, ctx.orgId, conv, body, f);
    const r = await repo.decideApproval(ctx.orgId, id, { status: "approved", decidedBy: ctx.userId, result: delivery.ok ? "Sent" : `Saved but not delivered: ${delivery.error}`, payload: { ...p, text: body } });
    await repo.addOpportunityActivity(ctx.orgId, { opportunityId: p.opportunityId, kind: "message", authorType: "user", authorId: ctx.userId, body: `${ctx.displayName} approved and sent the follow-up: "${body.slice(0, 200)}"` });
    await repo.updateOpportunity(ctx.orgId, p.opportunityId, { nextAction: "Wait for reply", nextActionAt: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10) });
    await repo.audit(ctx.orgId, { userId: ctx.userId, action: "approval.approved", entity: "approvals", entityId: id, after: { kind: a.kind } });
    return { approval: r, delivery };
  }

  throw new ValidationError(`Zemeelak doesn't know how to carry out "${a.kind}" yet`);
}
