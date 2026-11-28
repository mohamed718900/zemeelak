import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, t } from "@/lib/i18n";

const PLANNED = ["employees", "accounting", "sales", "hr", "receptionist", "procurement", "inventory", "marketing", "tasks", "reports", "integrations", "settings", "billing"];

export default async function Planned({ params }: { params: Promise<{ locale: string; module: string }> }) {
  const { locale, module } = await params;
  if (!isLocale(locale) || !PLANNED.includes(module)) notFound();
  const d = t(locale);
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-3 py-16">
      <h1 className="text-2xl font-semibold">{d.stage.title}</h1>
      <p className="leading-relaxed text-muted">{d.stage.body}</p>
      <Link href={`/${locale}/app`} className="btn btn-ghost">{d.stage.back}</Link>
    </div>
  );
}
