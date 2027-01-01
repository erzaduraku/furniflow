import { z } from "zod";

import { cabinetConfigSchema } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { DISHWASHER_ID, DISHWASHER_WIDTH_MM } from "./fittings";
import type { GroupPart } from "./place-group";
import { isFillerItem, kitchenRuns } from "./units";

/** "Të miat": cabinets of a kitchen kept for the next ones. */

const savedItem = z.union([
  z.object({ atMm: z.number().int().min(0).max(20000), dishwasher: z.literal(true) }),
  z.object({ atMm: z.number().int().min(0).max(20000), name: z.string().trim().min(1).max(120), config: cabinetConfigSchema }),
]);
export const SAVED_MAX = 30;
export const savedItemsSchema = z.array(savedItem).min(1).max(SAVED_MAX);
export const savedNameSchema = z.string().trim().min(1).max(80);
export type SavedItem = z.infer<typeof savedItem>;
export type SavedComponent = { id: string; name: string; items: SavedItem[] };

/** The chosen cabinets with their distances from the left. Null when they are not all on one wall. */
export function itemsToSave(ctx: RoomContext, layout: LayoutDocument, ids: readonly string[]): SavedItem[] | null {
  const runs = kitchenRuns(ctx, layout).map((run) => ({ run, units: run.units.filter((u) => ids.includes(u.id)) })).filter((r) => r.units.length);
  const wallIds = new Set(runs.map((r) => r.run.frame.wallId ?? r.run.key));
  if (wallIds.size !== 1) return null;
  const from = Math.min(...runs.flatMap((r) => r.units.map((u) => u.s)));
  // The base row first: uppers and a second row are put in above it.
  return runs.flatMap(({ units }) =>
    units.flatMap((u): SavedItem[] => {
      const atMm = Math.round(u.s - from);
      if (u.kind === "dishwasher") return [{ atMm, dishwasher: true }];
      const cabinet = layout.cabinets.find((c) => c.id === u.id);
      return cabinet && !isFillerItem(cabinet) ? [{ atMm, name: cabinet.name, config: { ...cabinet.config, ceilingExtension: undefined } }] : [];
    }),
  );
}

/** A dishwasher goes in last: it needs a cabinet beside it. */
export const savedParts = (items: readonly SavedItem[]): GroupPart[] =>
  [...items].sort((a, b) => Number("dishwasher" in a) - Number("dishwasher" in b)).map((i) => ({ atMm: i.atMm, item: "dishwasher" in i ? { componentId: DISHWASHER_ID, widthMm: DISHWASHER_WIDTH_MM } : { config: i.config, name: i.name } }));
