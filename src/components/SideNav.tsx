"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: [key: string, path: string, built: boolean][] = [
  ["overview", "", true], ["approvals", "approvals", true], ["employees", "employees", true], ["cs", "customer-service", true], ["inbox", "inbox", true], ["knowledge", "knowledge", true],
  ["accounting", "accounting", false], ["sales", "sales", true], ["hr", "hr", false], ["receptionist", "receptionist", false],
  ["procurement", "procurement", false], ["inventory", "inventory", false], ["marketing", "marketing", false], ["tasks", "tasks", false],
  ["reports", "reports", false], ["integrations", "integrations", true], ["settings", "settings", false], ["billing", "billing", false],
];

export function SideNav({ locale, labels }: { locale: string; labels: Record<string, string> }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {ITEMS.map(([key, p, built]) => {
        const href = `/${locale}/app${p ? "/" + p : ""}`;
        const active = p ? path.startsWith(href) : path === href;
        return (
          <Link key={key} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] ${active ? "bg-accent-soft font-semibold text-primary" : "text-muted hover:bg-soft hover:text-ink"} ${built ? "" : "opacity-60"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-accent" : "bg-transparent"}`} />
            {labels[key]}
          </Link>
        );
      })}
    </nav>
  );
}
