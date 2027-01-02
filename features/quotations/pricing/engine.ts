import { add, compare, dec, decOrNull, mul, percentOf, round2, sub, toFixed, ZERO, type Decimal } from "@/lib/money/decimal";

import type { DiscountType } from "../status";

/*
 * Quotation totals. Pure: no database, no React. Prices are typed by the admin; nothing is calculated from the design.
 *
 * Rules (all money exact decimals, rounding half away from zero):
 *   line total    round2(quantity × unit price)
 *   subtotal      Σ line totals
 *   discount      none: 0 | percent: round2(subtotal × % / 100) | amount: as entered (≤ subtotal)
 *   tax           round2((subtotal − discount) × tax rate / 100), 0 when no tax rate is given
 *   total         subtotal − discount + tax
 * A line without a price keeps a null unit price: the quotation is then incomplete and cannot be released.
 */

export type ExtraExpense = { description: string; amount: string };

/** The internal record a quotation keeps in the database; older, calculated quotations filled the rates. */
export type PricingConfig = {
  currency: string;
  marginPct: string | null;
  laborHourlyRate: string | null;
  laborMinutesPerPart: string | null;
  laborMinutesPerCabinet: string | null;
  includeInstallation: boolean;
  installationPerCabinet: string | null;
  installationPerCountertop: string | null;
  includeTransport: boolean;
  transportCost: string | null;
  extras: ExtraExpense[];
};

export type CostSource = {
  kind: "catalog" | "labor" | "installation" | "transport" | "extra" | "manual";
  priceId?: string;
  itemId?: string | null;
  unit?: string;
  unitCost?: string;
  currency?: string;
  detail?: string;
};

export function lineTotal(quantity: string, unitPrice: string | null): string | null {
  return unitPrice === null ? null : toFixed(round2(mul(dec(quantity), dec(unitPrice))), 2);
}

export function lineCost(quantity: string, unitCost: string | null): string | null {
  return unitCost === null ? null : toFixed(round2(mul(dec(quantity), dec(unitCost))), 2);
}

// ---------------------------------------------------------------------------------------------------------- totals

export type TotalsItem = { quantity: string; unitPrice: string | null; unitCost?: string | null };

export type TotalsInput = {
  items: readonly TotalsItem[];
  discountType: DiscountType;
  discountValue: string;
  /** Null = no tax configured. */
  taxRate: string | null;
};

export type QuotationTotals = {
  lines: { totalPrice: string | null; costTotal: string | null }[];
  subtotal: string;
  discount: string;
  taxAmount: string;
  total: string;
  /** Internal: Σ cost totals; null when any line has no cost. */
  costTotal: string | null;
  pricingComplete: boolean;
  missingPrices: number;
  errors: string[];
};

export function calculateTotals(input: TotalsInput): QuotationTotals {
  const errors: string[] = [];
  const lines = input.items.map((item) => ({ totalPrice: lineTotal(item.quantity, item.unitPrice), costTotal: lineCost(item.quantity, item.unitCost ?? null) }));
  const subtotal = add(...lines.map((l) => (l.totalPrice === null ? ZERO : dec(l.totalPrice))));
  const missingPrices = lines.filter((l) => l.totalPrice === null).length;

  const value = dec(input.discountValue);
  let discount = ZERO;
  if (input.discountType === "percent") {
    if (compare(value, dec(100)) > 0) errors.push("Zbritja në përqindje nuk mund të kalojë 100 %.");
    discount = round2(percentOf(subtotal, value));
  } else if (input.discountType === "amount") {
    discount = round2(value);
  }
  if (compare(discount, subtotal) > 0) {
    errors.push("Zbritja nuk mund ta kalojë nëntotalin.");
    discount = subtotal;
  }

  const taxable = sub(subtotal, discount);
  const taxAmount = input.taxRate === null ? ZERO : round2(percentOf(taxable, dec(input.taxRate)));
  const costs = lines.map((l) => decOrNull(l.costTotal));

  return {
    lines,
    subtotal: toFixed(subtotal, 2),
    discount: toFixed(discount, 2),
    taxAmount: toFixed(taxAmount, 2),
    total: toFixed(add(taxable, taxAmount), 2),
    costTotal: costs.some((c) => c === null) ? null : toFixed(add(...(costs as Decimal[])), 2),
    pricingComplete: missingPrices === 0,
    missingPrices,
    errors,
  };
}
