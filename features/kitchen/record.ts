import { z } from "zod";

import type { LayoutDocument } from "@/features/furniture/layout/types";
import { FRONT_FINISHES, HANDLE_FINISHES, WORKTOP_FINISHES, type KitchenFinishes } from "@/lib/kitchen/finishes";
import type { FitChange, FitModule } from "@/lib/kitchen/fit-changes";
import { hasCabinetsOf } from "@/lib/kitchen/signature";
import type { Pins } from "@/lib/kitchen/wall-sets";
import { templateById } from "@/lib/templates";

/** What step 3 remembers about a room's kitchen. Kept in this browser only; nothing outside the step may need it. */
export type KitchenRecord = {
  /** The ready-made kitchen that was put in the room last. */
  templateId: string | null;
  changes: FitChange[];
  pins: Pins;
  /** Only what the user chose; the rest comes from the ready-made kitchen. */
  finishes: Partial<KitchenFinishes>;
  /** Ids of the changes the user took back since the last fit, oldest first. */
  reverted: string[];
  /** The ready-made kitchen's own widths, for the list of changes. */
  modules: FitModule[];
  /** The cabinets as they were fitted; null when that is not known. */
  signature: string | null;
};

export const EMPTY_RECORD: KitchenRecord = { templateId: null, changes: [], pins: {}, finishes: {}, reverted: [], modules: [], signature: null };

const revertSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("width"), itemId: z.string(), widthMm: z.number() }),
  z.object({ kind: z.literal("remove"), itemId: z.string() }),
  z.object({ kind: z.literal("sink") }),
]);
const changeSchema = z.object({ id: z.string(), title: z.string(), reason: z.string(), itemIds: z.array(z.string()), revert: revertSchema.nullable() });
const idOf = <T extends string>(list: readonly { id: T }[]) => z.enum(list.map((f) => f.id) as [T, ...T[]]).optional().catch(undefined);

/** The first version stored only `templateId` and `changes`; every other field has a default. */
const recordSchema = z.object({
  templateId: z.string().nullable().catch(null),
  changes: z.array(changeSchema).catch([]),
  pins: z.object({ sink: z.string().optional(), hob: z.string().optional(), fridge: z.string().optional() }).catch({}),
  finishes: z.object({ fronts: idOf(FRONT_FINISHES), worktop: idOf(WORKTOP_FINISHES), handle: idOf(HANDLE_FINISHES) }).catch({}),
  reverted: z.array(z.string()).catch([]),
  modules: z.array(z.object({ id: z.string(), itemId: z.string(), label: z.string(), widthMm: z.number() })).catch([]),
  signature: z.string().nullable().catch(null),
});

/** A finish that no longer exists is dropped: as `undefined` it would hide the one of the ready-made kitchen. */
const known = <T extends object>(finishes: T): T => Object.fromEntries(Object.entries(finishes).filter(([, id]) => id !== undefined)) as T;

export function parseRecord(text: string | null): KitchenRecord {
  try {
    const parsed = recordSchema.safeParse(JSON.parse(text ?? "null"));
    if (!parsed.success) return EMPTY_RECORD;
    const record = { ...parsed.data, finishes: known(parsed.data.finishes) };
    return record.templateId !== null && templateById(record.templateId) ? record : { ...record, templateId: null, changes: [], reverted: [], modules: [], signature: null };
  } catch {
    return EMPTY_RECORD;
  }
}

/** Saved before the step noted what was taken back: some of it may be missing. */
export const isOldList = (record: KitchenRecord) => record.templateId !== null && record.signature === null;

/** The card and the changes to show: none for an empty room or a kitchen that did not come from this record. */
export function shownRecord(layout: LayoutDocument, record: KitchenRecord): Pick<KitchenRecord, "templateId" | "changes"> {
  const known = layout.cabinets.length > 0 && (record.signature === null || hasCabinetsOf(layout, record.signature));
  if (!known || !record.templateId) return { templateId: null, changes: [] };
  // After later edits a change is only listed while its cabinets still stand.
  const items = new Set([...layout.cabinets, ...(layout.objects ?? [])].map((i) => i.id));
  return { templateId: record.templateId, changes: record.changes.filter((c) => c.itemIds.every((id) => items.has(id))) };
}
