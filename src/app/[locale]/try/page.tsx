import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnv } from "@/lib/env";
import { isLocale } from "@/lib/i18n";
import { Logo } from "@/components/Logo";

export default async function Try({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const env = getEnv();
  const key = env.mode === "demo" ? "ws_baytalqahwa_demo" : process.env.PUBLIC_DEMO_WIDGET_KEY;
  const ar = locale === "ar";
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-6 py-10">
      <Link href={`/${locale}`}><Logo locale={locale} /></Link>
      <div className="flex flex-wrap gap-10">
        <div className="flex flex-[1_1_320px] flex-col gap-3">
          <h1 className="text-3xl font-semibold">{ar ? "جرّب موظف خدمة العملاء" : "Try the customer service agent"}</h1>
          <p className="leading-relaxed text-muted">{ar ? "هذه نافذة دردشة متجر قهوة تجريبي. اسأل عن التوصيل أو الأسعار أو اطلب التحدث مع موظف، ثم سجّل الدخول بحساب المالك لترى المحادثة في صندوق المحادثات." : "This is the chat widget of a sample coffee shop. Ask about delivery or prices, or ask for a person. Then sign in as the owner to see the conversation in the inbox."}</p>
          <Link href={`/${locale}/login`} className="btn btn-ghost self-start">{ar ? "افتح صندوق المحادثات" : "Open the inbox"}</Link>
        </div>
        {key ? (
          <iframe title={ar ? "نافذة الدردشة" : "Chat widget"} src={`/widget/${key}?lang=${locale}`} className="h-[620px] w-full max-w-[400px] rounded-[18px] border border-line shadow-lg" />
        ) : (
          <p className="card p-6 text-sm text-muted">{ar ? "لم يُضبط متجر العرض المباشر بعد (PUBLIC_DEMO_WIDGET_KEY)." : "The live demo store isn't set up yet (PUBLIC_DEMO_WIDGET_KEY)."}</p>
        )}
      </div>
    </main>
  );
}

export const dynamic = "force-dynamic";
