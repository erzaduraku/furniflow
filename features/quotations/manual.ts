import type { ManufacturingInput, ManufacturingResult } from "@/engines/manufacturing";
import { itemName } from "@/features/manufacturing/engine-text";
import { TERMS } from "@/lib/i18n/terms";
import { add, compare, dec, isDecimalText, toFixed, ZERO } from "@/lib/money/decimal";

import type { QuotationItemInput } from "./schemas";

/*
 * The price is typed by the admin. A quotation is still a list of items, told apart by `sourceReference`:
 * the typed total ("manual:total"), the admin's extra lines ("manual:extra", added to it) and what is included
 * ("included:…", text only, price 0). So every version keeps its own total and the database rules stay as they are:
 * an empty total is a missing price, which blocks sending.
 */

export const TOTAL_SOURCE = "manual:total";
export const EXTRA_SOURCE = "manual:extra";
const INCLUDED_PREFIX = "included:";

type Line = { sourceReference: string | null };
type PricedItem = Line & { unitPrice: string | null };

export const isManualQuotation = (items: readonly Line[]) => items.some((i) => i.sourceReference === TOTAL_SOURCE);
export const isTotalItem = (item: Line) => item.sourceReference === TOTAL_SOURCE;
export const isIncludedItem = (item: Line) => item.sourceReference?.startsWith(INCLUDED_PREFIX) ?? false;
/** Lines the admin typed; lines of an older, calculated quotation are not carried over. */
export const isExtraItem = (item: Line) => item.sourceReference === null || (item.sourceReference.startsWith("manual") && item.sourceReference !== TOTAL_SOURCE);

/** The rule of manual mode: a total above zero is required to send or download. */
export function hasManualTotal(items: readonly PricedItem[]): boolean {
  const price = items.find(isTotalItem)?.unitPrice;
  return !!price && isDecimalText(price) && compare(dec(price), ZERO) > 0;
}

const item = (id: string, sourceReference: string, description: string, unitPrice: string | null): QuotationItemInput => ({
  id,
  description,
  category: "other",
  quantity: "1",
  unit: "lump",
  unitPrice,
  unitCost: null,
  sourceReference,
  costSource: { kind: "manual" },
});

export const totalItem = (amount: string | null, id: string) => item(id, TOTAL_SOURCE, "Kuzhina sipas dizajnit", amount);
export const extraItem = (description: string, amount: string | null, id: string) => item(id, EXTRA_SOURCE, description, amount);

/** The hardware a client chooses; screws and connectors are not listed. */
const HARDWARE_GROUPS: Record<string, string> = { handle: TERMS.handles, runner: TERMS.runners, hinge: TERMS.hinges, legs: TERMS.legs, lift: "Ngritësit", pullout: "Mekanizmat tërheqës" };
const APPLIANCES: Record<string, string> = { oven: "furra", fridge: "frigoriferi", sink: "lavamani" };

const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];

/** "Çka përfshihet": what the kitchen is made of, without any price. */
export function includedLines(result: ManufacturingResult, input: Pick<ManufacturingInput, "cabinets">): string[] {
  const materialName = new Map(result.bom.filter((b) => b.kind === "board" && b.itemId).map((b) => [b.itemId!, itemName(b.name)]));
  // The plinth is cut like a body part but has a material of its own.
  const materialsOf = (...slots: string[]) => unique(result.parts.filter((p) => p.type !== "plinth" && slots.includes(p.materialSlot)).map((p) => (p.materialId ? materialName.get(p.materialId) : null)));
  const lines: string[] = [];
  const push = (label: string, values: string[]) => values.length && lines.push(`${label}: ${values.join(", ")}`);

  const boards = result.parts.filter((p) => p.type === "floating_shelf");
  // Two boards make one shelf; a unit of floating shelves is no cabinet.
  const shelves = boards.length / 2;
  const cabinets = result.summary.cabinets - new Set(boards.map((p) => p.instanceId)).size;
  if (cabinets > 0) lines.push(`Kabinete: ${cabinets}`);
  if (shelves) lines.push(shelves === 1 ? "1 raft i varur" : `${shelves} rafte të varura`);
  if (result.summary.fillers) lines.push(`${result.summary.fillers} mbushës`);
  const count = (type: string) => result.parts.filter((p) => p.type === type).length;
  const [ends, dishwashers] = [count("end_panel"), count("dishwasher_front")];
  if (ends) lines.push(ends === 1 ? "1 panel anësor" : `${ends} panele anësore`);
  if (dishwashers) lines.push(dishwashers === 1 ? "Fronti i pjatalarëses" : `${dishwashers} fronte pjatalarëseje`);
  push(TERMS.fronts, materialsOf("front", "door", "drawerFront"));
  push(TERMS.carcass, materialsOf("body", "side"));
  push(TERMS.countertop, unique(result.parts.filter((p) => p.source === "countertop").map((p) => (p.materialId ? materialName.get(p.materialId) : null))));

  const hardware = new Map<string, string[]>();
  for (const line of result.bom.filter((b) => b.kind === "hardware" && b.itemId)) {
    const group = HARDWARE_GROUPS[line.category];
    if (!group) continue;
    hardware.set(group, [...(hardware.get(group) ?? []), itemName(line.name)]);
  }
  for (const [group, names] of hardware) push(group, unique(names));

  push(
    TERMS.appliances,
    unique(
      input.cabinets.flatMap((c) => {
        const sections = (c.config as { sections?: { appliance?: string | null }[] } | null)?.sections ?? [];
        return sections.map((s) => (s.appliance ? APPLIANCES[s.appliance] : null));
      }),
    ),
  );
  return lines;
}

export type IncludedRow = "cabinets" | "countertop" | "hardware";

/** Which of the offer's rows an included line belongs to; lines start with what they list. */
export function includedRow(line: string): IncludedRow {
  if (line.startsWith(`${TERMS.countertop}:`)) return "countertop";
  return Object.values(HARDWARE_GROUPS).some((group) => line.startsWith(`${group}:`)) ? "hardware" : "cabinets";
}

export const includedItems = (lines: readonly string[], newId: () => string) => lines.map((text, i) => item(newId(), `${INCLUDED_PREFIX}${i}`, text.slice(0, 500), "0"));

export type ManualSummary = { total: string; extras: string; included: string[] };

/** For read-only screens: the typed total, the sum of the extras and the included text lines. */
export function manualSummary(items: readonly (PricedItem & { description: string })[]): ManualSummary {
  return {
    total: items.find(isTotalItem)?.unitPrice ?? "0",
    extras: toFixed(add(...items.filter(isExtraItem).map((i) => (i.unitPrice ? dec(i.unitPrice) : ZERO))), 2),
    included: items.filter((i) => isIncludedItem(i) || isExtraItem(i)).map((i) => i.description),
  };
}
