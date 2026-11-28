import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/cs/inbox";
import { getRepo } from "@/lib/data";
import { isLocale, t } from "@/lib/i18n";
import { ForbiddenError } from "@/lib/errors";
import { CopyButton } from "@/components/CopyButton";
import { SettingsForm } from "@/components/SettingsForm";

export default async function CustomerService({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const headersPromise = headers();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = t(locale);
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  try { requirePermission(ctx, "inbox.read"); } catch (e) {
    if (e instanceof ForbiddenError) return <p className="text-muted">{e.message}</p>;
    throw e;
  }
  const repo = getRepo();
  const [org, s, convs] = await Promise.all([repo.getOrg(ctx.orgId), repo.getCsSettings(ctx.orgId), repo.listConversations(ctx.orgId)]);
  const h = await headersPromise;
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const snippet = `<script src="${origin}/widget.js" data-workspace="${org?.widgetKey}" data-lang="${org?.defaultLocale}" async></script>`;
  const byIntent = new Map<string, number>();
  convs.forEach((c) => byIntent.set(c.intent ?? "general", (byIntent.get(c.intent ?? "general") ?? 0) + 1));
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{d.cs.title}</h1>
        <div className="flex gap-2">
          <Link href={`/widget/${org?.widgetKey}?lang=${locale}`} target="_blank" className="btn btn-ghost">{d.cs.tryIt}</Link>
          <Link href={`/${locale}/app/inbox`} className="btn btn-primary">{d.nav.inbox}</Link>
        </div>
      </div>
      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <div className="[grid-row:span_2]"><SettingsForm initial={s} d={d.cs} f={d.form} canEdit={ctx.permissions.includes("cs.configure")} /></div>
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-semibold">{d.cs.install}</h2>
          <p className="text-sm text-muted">{d.cs.installHelp}</p>
          <code dir="ltr" className="block overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-ink p-4 text-xs leading-relaxed text-bg">{snippet}</code>
          <CopyButton text={snippet} label={locale === "ar" ? "نسخ الكود" : "Copy code"} done={locale === "ar" ? "تم النسخ" : "Copied"} />
        </section>
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-semibold">{d.cs.knowledge}</h2>
          <p className="text-sm leading-relaxed text-muted">{d.cs.knowledgeHelp}</p>
          <Link href={`/${locale}/app/knowledge`} className="btn btn-ghost self-start">{d.kb.title}</Link>
          <h3 className="mt-2 text-sm font-semibold">{d.inbox.intent}</h3>
          {[...byIntent].length === 0 ? <p className="text-sm text-muted">{d.inbox.empty}</p> :
            [...byIntent].sort((a, b) => b[1] - a[1]).map(([k, n]) => <div key={k} className="flex justify-between text-sm"><span>{k.replace("_", " ")}</span><span className="text-muted">{n}</span></div>)}
        </section>
      </div>
    </div>
  );
}

export const dynamic = "force-dynamic";
