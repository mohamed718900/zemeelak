export function Logo({ locale, size = 34 }: { locale: "ar" | "en"; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size * 1.1} height={size} viewBox="0 0 46 42" aria-hidden="true">
        <circle cx="17" cy="21" r="14" fill="var(--accent-soft)" />
        <circle cx="29" cy="21" r="14" fill="none" stroke="var(--primary)" strokeWidth="2" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-xl font-semibold tracking-tight">{locale === "ar" ? "زميلك" : "zemeelak"}</span>
      </span>
    </span>
  );
}
