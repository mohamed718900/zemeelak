import type { Repo } from "../data/repo";
import type { EmployeeKind } from "../data/types";
import { requirePermission, type AuthContext } from "../cs/inbox";
import { ValidationError } from "../errors";

/** Which AI employees can be hired in this version. The rest are listed honestly as coming later. */
export const CATALOG: { kind: EmployeeKind; available: boolean; defaultName: { en: string; ar: string } }[] = [
  { kind: "customer_service", available: true, defaultName: { en: "Noura", ar: "نورة" } },
  { kind: "sales", available: true, defaultName: { en: "Sales Manager", ar: "مدير المبيعات" } },
  { kind: "receptionist", available: false, defaultName: { en: "Receptionist", ar: "موظف الاستقبال" } },
  { kind: "accountant", available: false, defaultName: { en: "Accountant", ar: "المحاسب" } },
  { kind: "inventory", available: false, defaultName: { en: "Inventory Manager", ar: "مدير المخزون" } },
  { kind: "procurement", available: false, defaultName: { en: "Procurement Manager", ar: "مدير المشتريات" } },
  { kind: "hr", available: false, defaultName: { en: "HR Manager", ar: "مدير الموارد البشرية" } },
  { kind: "marketing", available: false, defaultName: { en: "Marketing Manager", ar: "مدير التسويق" } },
];

export async function isHired(repo: Repo, orgId: string, kind: EmployeeKind) {
  return (await repo.listEmployees(orgId)).some((e) => e.kind === kind && e.enabled);
}

export async function marketplace(repo: Repo, ctx: AuthContext) {
  const [plan, hired] = await Promise.all([repo.getPlan(ctx.orgId), repo.listEmployees(ctx.orgId)]);
  const count = hired.filter((e) => e.enabled).length;
  return {
    plan, hiredCount: count, canManage: ctx.permissions.includes("team.manage"),
    employees: CATALOG.map((c) => {
      const h = hired.find((e) => e.kind === c.kind);
      return { kind: c.kind, available: c.available, hired: !!h?.enabled, displayName: h?.displayName ?? c.defaultName.en };
    }),
  };
}

export async function hire(repo: Repo, ctx: AuthContext, kind: string) {
  requirePermission(ctx, "team.manage");
  const entry = CATALOG.find((c) => c.kind === kind);
  if (!entry) throw new ValidationError("Unknown AI employee");
  if (!entry.available) throw new ValidationError("This AI employee isn't available yet");
  if (await isHired(repo, ctx.orgId, entry.kind)) return;
  const [plan, hired] = await Promise.all([repo.getPlan(ctx.orgId), repo.listEmployees(ctx.orgId)]);
  if (hired.filter((e) => e.enabled).length >= plan.maxAiEmployees) {
    throw new ValidationError(`Your ${plan.name} plan includes ${plan.maxAiEmployees} AI employee${plan.maxAiEmployees === 1 ? "" : "s"}. Release one or upgrade to hire more.`);
  }
  const existing = hired.find((e) => e.kind === entry.kind);
  await repo.setEmployee(ctx.orgId, entry.kind, true, existing?.displayName ?? entry.defaultName.en);
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "ai_employee.hired", entity: "ai_employees", entityId: null, after: { kind } });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} hired the ${entry.defaultName.en}`, targetType: "ai_employee", targetId: null });
}

export async function release(repo: Repo, ctx: AuthContext, kind: string) {
  requirePermission(ctx, "team.manage");
  const entry = CATALOG.find((c) => c.kind === kind);
  if (!entry) throw new ValidationError("Unknown AI employee");
  const hired = (await repo.listEmployees(ctx.orgId)).find((e) => e.kind === entry.kind);
  if (!hired?.enabled) return;
  await repo.setEmployee(ctx.orgId, entry.kind, false, hired.displayName);
  await repo.audit(ctx.orgId, { userId: ctx.userId, action: "ai_employee.released", entity: "ai_employees", entityId: null, after: { kind } });
  await repo.logActivity(ctx.orgId, { actor: ctx.userId, actorType: "user", action: `${ctx.displayName} released the ${entry.defaultName.en}. Its data is kept.`, targetType: "ai_employee", targetId: null });
}
