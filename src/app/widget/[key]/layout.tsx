import { FontLinks } from "@/components/fonts";
import "../../globals.css";

export const metadata = { title: "Chat", robots: { index: false } };

export default function WidgetLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head><FontLinks /></head>
      <body className="bg-transparent">{children}</body>
    </html>
  );
}
