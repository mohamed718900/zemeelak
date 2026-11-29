import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { isHired } from "@/lib/employees/service";
import { isLocale, t } from "@/lib/i18n";
import { SalesBoard } from "@/components/SalesBoard";

export const dynamic = "force-dynamic";

export default async function SalesPage({ params }: { params: Promise<{ locale: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  const d = t(locale);
  const hired = await isHired(getRepo(), ctx.orgId, "sales");
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
      <h1 className="text-2xl font-semibold">{d.sales.title}</h1>
      {!hired || !ctx.permissions.includes("sales.read") ? (
        <div className="card flex flex-col items-start gap-3 p-8">
          <p>{d.sales.notHired}</p>
          <Link href={`/${locale}/app/employees`} className="btn btn-primary">{d.sales.hireIt}</Link>
        </div>
      ) : (
        <SalesBoard d={d.sales} locale={locale} canManage={ctx.permissions.includes("sales.manage")} canTax={ctx.permissions.includes("billing.manage")} />
      )}
    </div>
  );
}
