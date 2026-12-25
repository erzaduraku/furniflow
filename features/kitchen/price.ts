import { generateCabinet } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingCatalog, type ManufacturingResult, type ManufacturingSettings } from "@/engines/manufacturing";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { calculateTotals, generateQuotationLines, type CatalogPrice, type PricedLine, type PricingConfig } from "@/features/quotations/pricing/engine";
import type { PriceItem } from "@/lib/hardware/price-item";
import type { ChoiceRules } from "@/lib/hardware/rules";
import { formatMoney } from "@/lib/money/decimal";

/*
 * Estimate of a kitchen that need not be saved, by the same engines and price list as a quotation. `offer` is null for
 * employees, who do not see prices.
 */

export type KitchenPricing = {
  catalog: ManufacturingCatalog;
  /** Articles and rules of the active supplier list; missing when there is none. */
  priceList?: PriceItem[];
  /** "ProLine · 12.12.2026" */
  listLabel?: string;
  choice?: ChoiceRules;
  hinges?: ManufacturingSettings["hardware"]["hinges"];
  /** Set when automatic pricing is off: no estimate is shown anywhere; admins still get the way to the offer. */
  manual?: { canQuote: boolean };
  offer: { prices: CatalogPrice[]; config: PricingConfig; taxRate: string | null; validityDays: number; quotationId: string | null; quotedAt: string | null } | null;
};

export type KitchenEstimate = {
  /** Formatted customer total of the lines that have a price; null when none has or prices are not shown. */
  total: string | null;
  /** The same total as plain decimal text, for comparing two layouts. */
  amount: string | null;
  missing: number;
  /** Handles, runners, hinges, legs and other hardware of the layout. */
  hardware: ManufacturingResult["bom"];
  /** Customer lines; empty when prices are not shown. */
  lines: PricedLine[];
  workshop: ManufacturingResult["status"];
};

export function estimateKitchen(layout: LayoutDocument, pricing: KitchenPricing): KitchenEstimate {
  const roomMaterials = layout.materialDefaults ?? {};
  const made = generateManufacturing({
    project: { id: layout.projectId, name: layout.projectId, code: null, version: null },
    cabinets: layout.cabinets.flatMap((c) => {
      const cabinet = generateCabinet(c.config);
      return cabinet.ok ? [{ instanceId: c.id, name: c.name, config: cabinet.cabinet.config, engineVersion: cabinet.cabinet.engineVersion, roomMaterials }] : [];
    }),
    countertops: layout.countertops.map((t) => ({ id: t.id, name: t.name, lengthMm: t.lengthMm, depthMm: t.depthMm, thicknessMm: t.thicknessMm, overhang: t.overhang, materialId: t.materialId, roomMaterials })),
    catalog: pricing.catalog,
    settings: {
      ...DEFAULT_MANUFACTURING_SETTINGS,
      hardware: { ...DEFAULT_MANUFACTURING_SETTINGS.hardware, ...(pricing.hinges ? { hinges: pricing.hinges } : {}), ...(pricing.choice ? { choice: pricing.choice } : {}) },
    },
    ...(pricing.priceList ? { priceList: pricing.priceList } : {}),
  });
  const offer = pricing.offer;
  const hardware = made.bom.filter((b) => b.kind === "hardware");
  if (!offer) return { total: null, amount: null, missing: 0, hardware, lines: [], workshop: made.status };
  const { lines } = generateQuotationLines(made, offer.prices, offer.config);
  const totals = calculateTotals({ items: lines, discountType: "none", discountValue: "0", taxRate: offer.taxRate });
  const priced = lines.length - totals.missingPrices;
  return {
    total: priced > 0 ? formatMoney(totals.total, offer.config.currency) : null,
    amount: priced > 0 ? totals.total : null,
    missing: totals.missingPrices,
    hardware,
    lines,
    workshop: made.status,
  };
}
