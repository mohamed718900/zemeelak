import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { isLocale, t } from "@/lib/i18n";
import { KnowledgeBase } from "@/components/KnowledgeBase";

export const dynamic = "force-dynamic";

export default async function KnowledgePage({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  const d = t(locale);
  if (!ctx.permissions.includes("knowledge.manage")) return <p className="text-muted">{locale === "ar" ? "ليست لديك صلاحية إدارة قاعدة المعرفة." : "You don't have permission to manage the knowledge base."}</p>;
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <div className="flex flex-col gap-1.5"><h1 className="text-2xl font-semibold">{d.kb.title}</h1><p className="text-sm text-muted">{d.kb.help}</p></div>
      <KnowledgeBase d={d.kb} locale={locale} />
    </div>
  );
}
