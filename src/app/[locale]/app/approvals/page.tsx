import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { isLocale, t } from "@/lib/i18n";
import { Approvals } from "@/components/Approvals";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (!(await ctxPromise)) redirect(`/${locale}/login`);
  const d = t(locale);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <div className="flex flex-col gap-1.5"><h1 className="text-2xl font-semibold">{d.appr.title}</h1><p className="text-sm text-muted">{d.appr.help}</p></div>
      <Approvals d={d.appr} names={d.emp.names} locale={locale} />
    </div>
  );
}
