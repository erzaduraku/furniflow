import { FILLER_SCREWS_ID, type BomItem, type ManufacturingResult } from "@/engines/manufacturing";
import { itemName } from "@/features/manufacturing/engine-text";
import {
  add,
  compare,
  dec,
  decOrNull,
  div,
  mul,
  percentOf,
  round,
  round2,
  sub,
  toFixed,
  ZERO,
  type Decimal,
} from "@/lib/money/decimal";

import { UNIT_LABELS, type DiscountType, type QuotationCategory, type QuotationUnit } from "../status";

/*
 * Deterministic quotation pricing. Pure: no database, no React.
 *
 * Rules (all money exact decimals, rounding half away from zero):
 *   quantity      rounded to 3 decimals (lines that round to 0 are skipped)
 *   unit cost     supplier price per unit, 4 decimals (internal only)
 *   unit price    round2(unit cost × (1 + margin % / 100))            customer-facing
 *   line total    round2(quantity × unit price)                       customer-facing
 *   cost total    round2(quantity × unit cost)                        internal only
 *   subtotal      Σ line totals
 *   discount      none: 0 | percent: round2(subtotal × % / 100) | amount: as entered (≤ subtotal)
 *   tax           round2((subtotal − discount) × tax rate / 100), 0 when no tax rate is configured
 *   total         subtotal − discount + tax
 * A line without a price keeps a null unit price: the quotation is then incomplete and cannot be released.
 */

export type PriceUnit = "sheet" | "m2" | "m" | "pcs" | "pair" | "set";

export type CatalogPrice = {
  id: string;
  materialId: string | null;
  hardwareId: string | null;
  unit: PriceUnit;
  unitCost: string;
  currency: string;
};

export type ExtraExpense = { description: string; amount: string };

/** Internal pricing configuration of one quotation (defaults come from the workshop settings). */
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

export type PricedLine = {
  description: string;
  category: QuotationCategory;
  quantity: string;
  unit: QuotationUnit;
  unitCost: string | null;
  unitPrice: string | null;
  sourceReference: string;
  costSource: CostSource | null;
  /** Why the price is missing (null = priced). */
  missingReason: string | null;
};

export type PricingIssue = { severity: "error" | "warning"; code: string; message: string; sourceReference?: string };

export type GeneratedPricing = { lines: PricedLine[]; issues: PricingIssue[] };

const HARDWARE_CATEGORY: Record<string, QuotationCategory> = {
  hinge: "hinges",
  runner: "drawer_systems",
  pullout: "drawer_systems",
  handle: "handles",
  legs: "hardware",
  lift: "hardware",
  connector: "hardware",
  screw: "hardware",
  shelf_support: "hardware",
  other: "accessories",
};

function boardCategory(category: string): QuotationCategory {
  if (category === "worktop") return "countertops";
  if (category === "mdf" || category === "hdf" || category === "plywood") return "panels";
  return "boards";
}

const qty3 = (value: Decimal) => round(value, 3);

/** Customer unit price from an internal unit cost and a margin in percent. */
export function customerUnitPrice(unitCost: string, marginPct: string): string {
  const cost = dec(unitCost);
  return toFixed(round2(add(cost, percentOf(cost, dec(marginPct)))), 2);
}

export function lineTotal(quantity: string, unitPrice: string | null): string | null {
  return unitPrice === null ? null : toFixed(round2(mul(dec(quantity), dec(unitPrice))), 2);
}

export function lineCost(quantity: string, unitCost: string | null): string | null {
  return unitCost === null ? null : toFixed(round2(mul(dec(quantity), dec(unitCost))), 2);
}

function findPrice(prices: readonly CatalogPrice[], kind: "material" | "hardware", id: string | null, unit: PriceUnit) {
  if (!id) return undefined;
  return prices.find((p) => (kind === "material" ? p.materialId === id : p.hardwareId === id) && p.unit === unit);
}

type Draft = Omit<PricedLine, "unitPrice" | "quantity" | "unitCost"> & { quantity: Decimal; unitCost: string | null };

function bomLine(item: BomItem, prices: readonly CatalogPrice[], currency: string): Draft {
  const sourceReference = `bom:${item.key}`;
  const base = { sourceReference, costSource: null, missingReason: null };

  if (item.kind === "board") {
    const description = `${itemName(item.name)}${item.thicknessMm ? ` ${item.thicknessMm} mm` : ""}`;
    const category = boardCategory(item.category);
    const sheet = item.unit === "sheet" ? findPrice(prices, "material", item.itemId, "sheet") : undefined;
    const area = findPrice(prices, "material", item.itemId, "m2");
    const areaQty = item.unit === "sheet" ? item.requiredWithWaste : item.quantity;
    const chosen = sheet ? { price: sheet, quantity: dec(item.quantity), unit: "sheet" as const } : area && areaQty !== null ? { price: area, quantity: dec(areaQty), unit: "m2" as const } : null;
    if (!chosen) {
      return { ...base, description, category, quantity: dec(item.quantity), unit: item.unit === "sheet" ? "sheet" : "m2", unitCost: null, missingReason: item.itemId ? `Pa çmim për ${item.unit === "sheet" ? "fletë ose m²" : "m²"}: ${item.itemId}` : "Materiali nuk është caktuar" };
    }
    return withCatalogPrice({ ...base, description, category, quantity: chosen.quantity, unit: chosen.unit, unitCost: null }, chosen.price, currency);
  }

  if (item.kind === "edge_banding") {
    const name = itemName(item.name);
    const description = `${name.startsWith("Kantim") ? "" : "Kantim "}${name}${item.thicknessMm ? ` ${item.thicknessMm} mm` : ""}`;
    const price = findPrice(prices, "material", item.itemId, "m");
    const draft: Draft = { ...base, description, category: "edge_banding", quantity: dec(item.requiredWithWaste ?? item.quantity), unit: "m", unitCost: null };
    if (!price) return { ...draft, missingReason: item.itemId ? `Pa çmim për metër: ${item.itemId}` : "Materiali i kantimit nuk është caktuar" };
    return withCatalogPrice(draft, price, currency);
  }

  const unit = (item.unit === "pair" || item.unit === "set" || item.unit === "m" ? item.unit : "pcs") satisfies PriceUnit;
  const draft: Draft = { ...base, description: itemName(item.name), category: HARDWARE_CATEGORY[item.category] ?? "accessories", quantity: dec(item.quantity), unit, unitCost: null };
  const price = findPrice(prices, "hardware", item.itemId, unit);
  if (!price && item.itemId?.startsWith("list:")) return { ...draft, missingReason: "Pa çmim në listën aktive të furnitorit" };
  if (!price) return { ...draft, missingReason: item.itemId ? `Pa çmim për ${UNIT_LABELS[unit]}: ${item.itemId}` : "Produkti i hekurishtes nuk është caktuar" };
  return withCatalogPrice(draft, price, currency);
}

function withCatalogPrice(draft: Draft, price: CatalogPrice, currency: string): Draft {
  if (price.currency !== currency) return { ...draft, missingReason: `Çmimi për ${price.materialId ?? price.hardwareId} është në ${price.currency}, oferta është në ${currency}` };
  return {
    ...draft,
    unitCost: toFixed(dec(price.unitCost), 4),
    costSource: { kind: "catalog", priceId: price.id, itemId: price.materialId ?? price.hardwareId, unit: price.unit, unitCost: price.unitCost, currency: price.currency },
  };
}

function fixedCostLine(
  description: string,
  category: QuotationCategory,
  quantity: Decimal,
  unit: QuotationUnit,
  unitCost: string | null,
  sourceReference: string,
  kind: CostSource["kind"],
  missing: string,
): Draft {
  return {
    description,
    category,
    quantity,
    unit,
    unitCost: unitCost === null ? null : toFixed(dec(unitCost), 4),
    sourceReference,
    costSource: unitCost === null ? null : { kind, unitCost },
    missingReason: unitCost === null ? missing : null,
  };
}

/**
 * Quotation lines from a manufacturing result (BOM + summary counts) and the pricing configuration. Every BOM row becomes
 * one line; labor, installation, transport and extra expenses follow. Missing prices are reported, never guessed.
 */
export function generateQuotationLines(
  result: Pick<ManufacturingResult, "bom" | "summary">,
  prices: readonly CatalogPrice[],
  config: PricingConfig,
): GeneratedPricing {
  const issues: PricingIssue[] = [];
  // Without an article in the supplier list the filler screws have no price; four screws do not hold up an offer.
  const drafts: Draft[] = result.bom.filter((item) => item.itemId !== FILLER_SCREWS_ID).map((item) => bomLine(item, prices, config.currency));

  const { parts, cabinets, countertops } = result.summary;
  if (parts + cabinets > 0) {
    const { laborHourlyRate: rate, laborMinutesPerPart: perPart, laborMinutesPerCabinet: perCabinet } = config;
    if (perPart === null || perCabinet === null) {
      drafts.push(fixedCostLine("Puna në punëtori", "labor", dec(1), "lump", null, "labor:workshop", "labor", "Minutat e punës për pjesë/kuti nuk janë caktuar"));
    } else {
      const minutes = add(mul(dec(parts), dec(perPart)), mul(dec(cabinets), dec(perCabinet)));
      const hours = round(div(minutes, dec(60)), 2);
      if (compare(hours, ZERO) > 0)
        drafts.push(fixedCostLine(`Puna në punëtori (${parts} pjesë, ${cabinets} kuti)`, "labor", hours, "h", rate, "labor:workshop", "labor", "Çmimi i punës për orë nuk është caktuar"));
    }
  }

  if (config.includeInstallation) {
    if (cabinets > 0)
      drafts.push(fixedCostLine("Montimi i kutive", "installation", dec(cabinets), "pcs", config.installationPerCabinet, "installation:cabinets", "installation", "Çmimi i montimit për kuti nuk është caktuar"));
    if (countertops > 0)
      drafts.push(fixedCostLine("Montimi i banakut", "installation", dec(countertops), "pcs", config.installationPerCountertop, "installation:countertops", "installation", "Çmimi i montimit për banak nuk është caktuar"));
  }

  if (config.includeTransport) drafts.push(fixedCostLine("Transporti", "transport", dec(1), "lump", config.transportCost, "transport", "transport", "Kosto e transportit nuk është caktuar"));

  config.extras.forEach((extra, index) => drafts.push(fixedCostLine(extra.description, "other", dec(1), "lump", extra.amount, `extra:${index}`, "extra", "Mungon shuma")));

  if (config.marginPct === null) issues.push({ severity: "error", code: "margin_missing", message: "Fitimi nuk është caktuar: çmimet për klientin nuk mund të llogariten." });

  const lines: PricedLine[] = [];
  for (const draft of drafts) {
    const quantity = qty3(draft.quantity);
    if (compare(quantity, ZERO) <= 0) {
      issues.push({ severity: "warning", code: "zero_quantity", message: `${draft.description}: sasia rrumbullakohet në 0 dhe rreshti u la jashtë.`, sourceReference: draft.sourceReference });
      continue;
    }
    const missingReason = draft.missingReason ?? (config.marginPct === null && draft.unitCost !== null ? "Fitimi nuk është caktuar" : null);
    const unitPrice = draft.unitCost !== null && config.marginPct !== null ? customerUnitPrice(draft.unitCost, config.marginPct) : null;
    if (draft.missingReason) issues.push({ severity: "error", code: "price_missing", message: `${draft.description}: ${draft.missingReason}.`, sourceReference: draft.sourceReference });
    lines.push({ ...draft, quantity: toFixed(quantity, 3), unitPrice, missingReason });
  }
  return { lines, issues };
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
