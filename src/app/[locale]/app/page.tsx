import Link from "next/link";
import { notFound } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getRepo } from "@/lib/data";
import { isLocale, t } from "@/lib/i18n";
import { StatusBadge } from "@/components/StatusBadge";

export default async function Overview({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = t(locale);
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  const repo = getRepo();
  const canInbox = ctx.permissions.includes("inbox.read");
  const [convs, activity, integrations] = await Promise.all([
    canInbox ? repo.listConversations(ctx.orgId) : Promise.resolve([]),
    repo.listActivity(ctx.orgId, 12),
    repo.listIntegrations(ctx.orgId),
  ]);
  const open = convs.filter((c) => c.status !== "resolved").length;
  const waiting = convs.filter((c) => c.status === "waiting_human").length;
  const resolved = convs.filter((c) => c.status === "resolved").length;
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });

  const kpis = [[d.overview.open, open, "text-ink"], [d.overview.waiting, waiting, waiting ? "text-warn" : "text-ink"], [d.overview.resolved, resolved, "text-good"]] as const;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold">{d.overview.greeting}, {ctx.displayName.split(" ")[0]}</h1>
        {canInbox && <Link href={`/${locale}/app/inbox`} className="btn btn-primary">{d.overview.openInbox}</Link>}
      </div>
      {canInbox && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
          {kpis.map(([label, v, cls]) => (
            <div key={label} className="card flex flex-col gap-1.5 p-5"><span className="text-xs text-muted">{label}</span><span className={`text-3xl font-semibold ${cls}`}>{v}</span></div>
          ))}
        </div>
      )}
      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <section className="card flex flex-col gap-3 p-5 [grid-column:span_2/span_2] max-md:[grid-column:auto]">
          <h2 className="font-semibold">{d.overview.activity}</h2>
          {activity.length === 0 ? <p className="text-sm text-muted">{d.overview.noActivity}</p> : (
            <ul className="flex flex-col">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-4 border-b border-line py-2.5 text-sm last:border-0">
                  <span className="w-28 shrink-0 text-muted">{fmt.format(new Date(a.createdAt))}</span>
                  <span className={`w-24 shrink-0 font-medium ${a.actorType === "ai" ? "text-accent-text" : ""}`}>{a.actorType === "ai" ? a.actor : a.actorType === "user" ? (locale === "ar" ? "الفريق" : "Team") : "System"}</span>
                  <span className="min-w-0 break-words">{a.action}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-semibold">{d.overview.channels}</h2>
          {integrations.map((i) => (
            <div key={i.channel} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0">
              <span>{d.channels[i.channel as keyof typeof d.channels] ?? i.channel}</span>
              <StatusBadge tone={i.status === "live" ? "good" : i.status === "sandbox" ? "warn" : i.status === "error" ? "bad" : "muted"}>{d.channelStatus[i.status]}</StatusBadge>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

export const dynamic = "force-dynamic";
