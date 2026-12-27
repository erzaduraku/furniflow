import { dec } from "@/lib/money/decimal";
import type { Json } from "@/types/database";

import { calculateTotals, type PricedLine, type QuotationTotals } from "./pricing/engine";
import type { QuotationDraft, QuotationItemInput } from "./schemas";

/*
 * Turns a validated draft into the JSON the `create_quotation` / `save_quotation_draft` functions store. Totals are always
 * recomputed here (server-side); the database checks them again against the items and its own rounding.
 */

export type QuotationPayload = {
  header: Record<string, Json>;
  items: Json[];
  internal: Record<string, Json>;
  totals: QuotationTotals;
};

export function buildQuotationPayload(
  draft: QuotationDraft,
  source: { manufacturingSnapshotId: string | null; sourceProjectVersion: number | null; changeSummary?: Record<string, Json> | null },
): QuotationPayload {
  const totals = calculateTotals({ items: draft.items, discountType: draft.discountType, discountValue: draft.discountValue, taxRate: draft.taxRate });
  return {
    totals,
    header: {
      currency: draft.pricing.currency,
      subtotal: totals.subtotal,
      discount_type: draft.discountType,
      discount_value: draft.discountType === "none" ? "0" : draft.discountValue,
      discount: totals.discount,
      tax_rate: draft.taxRate,
      tax_amount: totals.taxAmount,
      total_amount: totals.total,
      pricing_complete: totals.pricingComplete,
      valid_until: draft.validUntil,
      notes: draft.notes ?? null,
      terms: draft.terms ?? null,
      manufacturing_snapshot_id: source.manufacturingSnapshotId,
      source_project_version: source.sourceProjectVersion,
      // JSON null is not SQL NULL: the column's check rejects it, so the key is left out (same for `cost_source` below).
      ...(source.changeSummary && Object.keys(source.changeSummary).length > 0 ? { change_summary: source.changeSummary } : {}),
    },
    items: draft.items.map((item, position) => ({
      id: item.id,
      position,
      description: item.description,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      unit_price: item.unitPrice,
      total_price: totals.lines[position].totalPrice,
      source_reference: item.sourceReference,
      unit_cost: item.unitCost,
      cost_total: totals.lines[position].costTotal,
      ...(item.costSource ? { cost_source: item.costSource } : {}),
    })),
    internal: {
      pricing: draft.pricing as unknown as Json,
      cost_total: totals.costTotal,
      internal_notes: draft.internalNotes ?? null,
    },
  };
}

export function lineToItem(line: PricedLine, id: string): QuotationItemInput {
  return {
    id,
    description: line.description,
    category: line.category,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: line.unitPrice,
    unitCost: line.unitCost,
    sourceReference: line.sourceReference,
    costSource: line.costSource,
  };
}

/** Generated lines come from manufacturing/pricing (`bom:`, `labor:` …); manual lines have no source reference. */
export const isGeneratedItem = (item: { sourceReference: string | null }) => item.sourceReference !== null && !item.sourceReference.startsWith("manual");

// ------------------------------------------------------------------------------------------------ version diff

export type VersionItem = { description: string; quantity: string; unitPrice: string | null; sourceReference: string | null };

export type VersionDiff = {
  added: string[];
  removed: string[];
  changed: { description: string; field: "quantity" | "unit price"; from: string | null; to: string | null }[];
};

/** Item-level changes between two versions (matched by source reference, else by description). */
export function diffVersions(previous: readonly VersionItem[], current: readonly VersionItem[]): VersionDiff {
  const key = (item: VersionItem) => item.sourceReference ?? `desc:${item.description}`;
  const before = new Map(previous.map((item) => [key(item), item]));
  const after = new Map(current.map((item) => [key(item), item]));
  const diff: VersionDiff = { added: [], removed: [], changed: [] };
  for (const [k, item] of after) {
    const old = before.get(k);
    if (!old) {
      diff.added.push(item.description);
      continue;
    }
    if (dec(old.quantity) !== dec(item.quantity)) diff.changed.push({ description: item.description, field: "quantity", from: old.quantity, to: item.quantity });
    if ((old.unitPrice === null ? null : dec(old.unitPrice)) !== (item.unitPrice === null ? null : dec(item.unitPrice)))
      diff.changed.push({ description: item.description, field: "unit price", from: old.unitPrice, to: item.unitPrice });
  }
  for (const [k, item] of before) if (!after.has(k)) diff.removed.push(item.description);
  return diff;
}
