import { z } from "zod";
import type { Repo } from "../data/repo";
import { requirePermission, type AuthContext } from "./inbox";
import { parse } from "./validate";

const line = (max: number, label: string) => z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const settingsSchema = z.object({
  agentName: line(40, "Agent name"),
  personality: line(300, "Personality"),
  languages: z.array(z.enum(["ar", "en"])).min(1, "Choose at least one language").max(2),
  welcomeMessage: z.object({ ar: line(400, "Arabic welcome message"), en: line(400, "English welcome message") }),
  workingHours: z.string().trim().max(120, "Working hours text is too long"),
  escalationKeywords: z.array(z.string().trim().min(2).max(40)).max(50, "Up to 50 handover words"),
  responseInstructions: z.string().trim().max(1500, "Instructions are too long (1,500 characters max)"),
});

export async function getSettings(repo: Repo, ctx: AuthContext) {
  requirePermission(ctx, "inbox.read");
  return repo.getCsSettings(ctx.orgId);
}

export async function saveSettings(repo: Repo, ctx: AuthContext, body: unknown) {
  requirePermission(ctx, "cs.configure");
  const next = parse(settingsSchema, body);
  next.escalationKeywords = [...new Set(next.escalationKeywords.map((k) => k.toLowerCase()))];
  const before = await repo.getCsSettings(ctx.orgId);
  const saved = await repo.updateCsSettings(ctx.orgId, next);
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "cs_settings.updated", entity: "cs_settings", entityId: null, before, after: saved });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} updated the customer service agent's settings`, targetType: "cs_settings", targetId: null });
  return saved;
}
