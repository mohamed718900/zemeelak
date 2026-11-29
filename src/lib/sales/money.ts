import type { QuoteLine, TaxSettings } from "../data/types";

/**
 * Deterministic quotation maths. Everything is calculated in piastres
 * (1/100 EGP) as integers, then converted back, so totals never drift.
 */
const toP = (egp: number) => Math.round(egp * 100);
const fromP = (p: number) => p / 100;

export interface QuoteTotals { lines: (QuoteLine & { lineTotal: number })[]; subtotal: number; taxRate: number | null; taxLabel: string | null; tax: number; total: number }

export function computeQuote(lines: QuoteLine[], tax: TaxSettings): QuoteTotals {
  const priced = lines.map((l) => {
    // quantity may have up to 3 decimals (e.g. 2.5 kg)
    const qtyMilli = Math.round(l.quantity * 1000);
    const lineP = Math.round((toP(l.unitPrice) * qtyMilli) / 1000);
    return { ...l, lineTotal: fromP(lineP), _p: lineP };
  });
  const subP = priced.reduce((a, l) => a + l._p, 0);
  const rate = tax.enabled && tax.rate != null ? tax.rate : null;
  const taxP = rate == null ? 0 : Math.round((subP * Math.round(rate * 100)) / 10000);
  return {
    lines: priced.map(({ _p, ...l }) => { void _p; return l; }),
    subtotal: fromP(subP),
    taxRate: rate,
    taxLabel: rate == null ? null : tax.label,
    tax: fromP(taxP),
    total: fromP(subP + taxP),
  };
}

export function formatEGP(n: number, locale: "ar" | "en" = "en") {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 2 }).format(n);
}
