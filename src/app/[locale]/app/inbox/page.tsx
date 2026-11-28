import { notFound } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { redirect } from "next/navigation";
import { isLocale, t } from "@/lib/i18n";
import { Inbox } from "@/components/Inbox";

export default async function InboxPage({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  const d = t(locale);
  if (!ctx.permissions.includes("inbox.read")) return <p className="text-muted">{locale === "ar" ? "ليست لديك صلاحية عرض المحادثات." : "You don't have permission to view conversations."}</p>;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{d.inbox.title}</h1>
      <Inbox d={d.inbox} locale={locale} userId={ctx.userId} canAssign={ctx.permissions.includes("inbox.assign")} canReply={ctx.permissions.includes("inbox.reply")} deliveryFailed={d.delivery.failed} />
    </div>
  );
}

export const dynamic = "force-dynamic";
