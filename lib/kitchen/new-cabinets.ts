import { z } from "zod";

import { CABINET_DEFINITIONS, WORKSHOP_PROFILE_ID, type CabinetConfig } from "@/engines/cabinet";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { BASE_BOX_MM } from "./cabinets";
import { EDGING_MAX_MM, LEG_RANGE_MM } from "./leg-limits";

/** What a firm sets once for every new cabinet (Cilësimet › Materialet). Saved cabinets keep what they were made with. */
export type NewCabinetDefaults = {
  legHeightMm: number;
  /** Null: the edging every cabinet has without a choice. */
  edgeBanding: { materialId: string; thicknessMm: number } | null;
};

const stored = z.object({
  legHeightMm: z.number().int().min(LEG_RANGE_MM.min).max(LEG_RANGE_MM.max),
  edgeBanding: z.object({ materialId: z.string().min(1), thicknessMm: z.number().positive().max(EDGING_MAX_MM) }).nullable().catch(null),
});

/** Undefined when nothing valid is stored: new cabinets are then made as before. */
export const readNewCabinetDefaults = (value: unknown): NewCabinetDefaults | undefined => stored.safeParse(value).data;

export function withEdging(config: CabinetConfig, defaults: NewCabinetDefaults | undefined): CabinetConfig {
  const band = defaults?.edgeBanding;
  return band ? { ...config, materials: { ...config.materials, edgeBanding: band.materialId }, edgeBanding: { ...config.edgeBanding, thickness: band.thicknessMm } } : config;
}

const isA = (category: "base" | "tall", c: CabinetConfig) => c.profileId === WORKSHOP_PROFILE_ID && CABINET_DEFINITIONS[c.type].category === category;

/** Legs a new cabinet shares with the ones in the room: one worktop lies on all base cabinets, and a tall one follows the other tall ones first. */
function legsInRoom(layout: LayoutDocument, category: "base" | "tall"): number | undefined {
  const configs = layout.cabinets.map((c) => c.config);
  const tall = category === "tall" ? configs.find((c) => isA("tall", c) && c.base.type === "legs") : undefined;
  return (tall ?? configs.find((c) => isA("base", c) && c.height - c.base.height === BASE_BOX_MM))?.base.height;
}

/** A cabinet from the library with the firm's edging, on the legs of the cabinets already there or else on the firm's. */
export function withNewCabinetDefaults(config: CabinetConfig, defaults: NewCabinetDefaults | undefined, layout?: LayoutDocument): CabinetConfig {
  const edged = withEdging(config, defaults);
  // The generic types stand on a plinth of their own height.
  if (config.profileId !== WORKSHOP_PROFILE_ID || config.base.type === "none") return edged;
  const base = isA("base", config);
  const legs = (layout && legsInRoom(layout, base ? "base" : "tall")) ?? defaults?.legHeightMm;
  if (legs === undefined) return edged;
  // Under a worktop the box keeps its size; a tall cabinet keeps its height under the ceiling.
  const taller = base ? legs - config.base.height : 0;
  return { ...edged, height: config.height + taller, base: { ...config.base, height: legs } };
}
