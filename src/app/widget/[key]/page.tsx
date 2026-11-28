import { ChatWidget } from "@/components/ChatWidget";
import { notFound } from "next/navigation";

export default async function WidgetPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { key } = await params;
  const { lang } = await searchParams;
  if (!/^ws_[A-Za-z0-9_]{4,60}$/.test(key)) notFound();
  return <ChatWidget widgetKey={key} initialLang={lang === "en" ? "en" : lang === "ar" ? "ar" : undefined} />;
}
