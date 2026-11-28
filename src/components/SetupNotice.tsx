import { t, type Locale } from "@/lib/i18n";

export function SetupNotice({ locale }: { locale: Locale }) {
  const d = t(locale);
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold">{d.setup.title}</h1>
      <p className="leading-relaxed text-muted">{d.setup.body}</p>
    </main>
  );
}
