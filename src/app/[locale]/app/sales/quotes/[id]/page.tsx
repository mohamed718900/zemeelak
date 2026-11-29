import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";
import { getRepo } from "@/lib/data";
import { isLocale, t } from "@/lib/i18n";
import { formatEGP } from "@/lib/sales/money";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function QuotePrintPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const ctxPromise = getAuthContext(); // before any other await
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await ctxPromise;
  if (!ctx) redirect(`/${locale}/login`);
  if (!ctx.permissions.includes("sales.read")) notFound();
  const repo = getRepo();
  const q = await repo.getQuote(ctx.orgId, id);
  if (!q) notFound();
  const [org, opp] = await Promise.all([repo.getOrg(ctx.orgId), repo.getOpportunity(ctx.orgId, q.opportunityId)]);
  const customer = opp?.customerId ? await repo.getCustomer(ctx.orgId, opp.customerId) : null;
  const d = t(locale).sales;
  const egp = (n: number) => formatEGP(n, locale);
  const date = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "long" });
  const ar = locale === "ar";
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex justify-end print:hidden"><PrintButton label={d.print} /></div>
      <article className="card flex flex-col gap-6 p-10 print:border-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6">
          <div><h1 className="text-2xl font-semibold">{org?.name}</h1></div>
          <div className="text-end text-sm">
            <p className="text-lg font-semibold">{ar ? "عرض سعر" : "Quotation"} {q.number}</p>
            <p className="text-muted">{date.format(new Date(q.createdAt))}</p>
            {q.validUntil && <p className="text-muted">{ar ? "صالح حتى" : "Valid until"} {date.format(new Date(q.validUntil))}</p>}
          </div>
        </header>
        {customer && (
          <div className="text-sm"><p className="text-muted">{ar ? "إلى" : "To"}</p><p dir="auto" className="font-medium">{customer.name ?? ""}</p><p dir="ltr" className={ar ? "text-end" : ""}>{[customer.phone, customer.email].filter(Boolean).join(" · ")}</p></div>
        )}
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-muted"><th className="py-2 text-start font-medium">{d.item}</th><th className="py-2 text-end font-medium">{d.qty}</th><th className="py-2 text-end font-medium">{d.price}</th><th className="py-2 text-end font-medium">{d.total}</th></tr></thead>
          <tbody>
            {q.lines.map((l, i) => (
              <tr key={i} className="border-b border-line"><td dir="auto" className="py-2">{l.description}</td><td className="py-2 text-end">{l.quantity}</td><td className="py-2 text-end">{egp(l.unitPrice)}</td><td className="py-2 text-end">{egp(Math.round(l.unitPrice * l.quantity * 100) / 100)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-col items-end gap-1 text-sm">
          <span>{d.subtotal}: {egp(q.subtotal)}</span>
          {q.taxRate != null && <span>{q.taxLabel} {q.taxRate}%: {egp(q.tax)}</span>}
          <span className="text-lg font-semibold">{d.total}: {egp(q.total)}</span>
        </div>
        {q.notes && <p dir="auto" className="whitespace-pre-wrap rounded-xl bg-soft p-4 text-sm">{q.notes}</p>}
      </article>
    </div>
  );
}
