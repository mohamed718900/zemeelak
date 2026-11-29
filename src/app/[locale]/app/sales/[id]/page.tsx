import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { isHired } from "@/lib/employees/service";
import { isLocale, t } from "@/lib/i18n";
import { LeadDetail } from "@/components/LeadDetail";

export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  const d = t(locale);
  const repo = getRepo();
  if (!(await isHired(repo, ctx.orgId, "sales"))) {
    return <div className="card mx-auto flex max-w-xl flex-col items-start gap-3 p-8"><p>{d.sales.notHired}</p><Link href={`/${locale}/app/employees`} className="btn btn-primary">{d.sales.hireIt}</Link></div>;
  }
  const tax = await repo.getTaxSettings(ctx.orgId);
  return (
    <div className="mx-auto max-w-6xl">
      <LeadDetail id={id} d={d.sales} locale={locale} canManage={ctx.permissions.includes("sales.manage")} tax={tax} />
    </div>
  );
}
