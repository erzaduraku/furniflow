import { z } from "zod";

import { CABINET_DEFINITIONS, WORKSHOP_PROFILE_ID, type CabinetConfig } from "@/engines/cabinet";

/** What a firm sets once for every new cabinet (Cilësimet › Materialet). Saved cabinets keep what they were made with. */
export type NewCabinetDefaults = {
  legHeightMm: number;
  /** Null: the edging every cabinet has without a choice. */
  edgeBanding: { materialId: string; thicknessMm: number } | null;
};

export const STANDARD_LEG_MM = 100;
/** Shorter legs take no plinth; taller ones leave less than 400 mm between the worktop and the upper cabinets. */
export const LEG_RANGE_MM = { min: 60, max: 180 } as const;
/** Thickest band a cabinet accepts. */
export const EDGING_MAX_MM = 3;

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

/** A cabinet from the library on the firm's legs and with its edging. */
export function withNewCabinetDefaults(config: CabinetConfig, defaults: NewCabinetDefaults | undefined): CabinetConfig {
  const edged = withEdging(config, defaults);
  // The generic types stand on a plinth of their own height.
  if (!defaults || config.profileId !== WORKSHOP_PROFILE_ID || config.base.type === "none") return edged;
  const legs = defaults.legHeightMm;
  // Under a worktop the box keeps its size; a tall cabinet keeps its height under the ceiling.
  const taller = CABINET_DEFINITIONS[config.type].category === "base" ? legs - config.base.height : 0;
  return { ...edged, height: config.height + taller, base: { ...config.base, height: legs } };
}
