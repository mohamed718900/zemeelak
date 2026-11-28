import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { isLocale, t } from "@/lib/i18n";
import { Inbox } from "@/components/Inbox";

export default async function InboxPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await requireAuth();
  const d = t(locale);
  if (!ctx.permissions.includes("inbox.read")) return <p className="text-muted">{locale === "ar" ? "ليست لديك صلاحية عرض المحادثات." : "You don't have permission to view conversations."}</p>;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{d.inbox.title}</h1>
      <Inbox d={d.inbox} locale={locale} userId={ctx.userId} canAssign={ctx.permissions.includes("inbox.assign")} canReply={ctx.permissions.includes("inbox.reply")} />
    </div>
  );
}

export const dynamic = "force-dynamic";
