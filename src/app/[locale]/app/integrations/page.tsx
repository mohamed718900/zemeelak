import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { isLocale, t } from "@/lib/i18n";
import { Channels } from "@/components/Channels";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const headersPromise = headers();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  const h = await headersPromise;
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const d = t(locale);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <div className="flex flex-col gap-1.5"><h1 className="text-2xl font-semibold">{d.integ.title}</h1><p className="text-sm text-muted">{d.integ.help}</p></div>
      <Channels d={d.integ} statusLabels={d.channelStatus} canManage={ctx.permissions.includes("team.manage")} webhookUrl={`${origin}/api/channels/whatsapp/webhook`} demo={getEnv().mode === "demo"} />
    </div>
  );
}
