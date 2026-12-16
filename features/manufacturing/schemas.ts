import { z } from "zod";

import { DEFAULT_MANUFACTURING_SETTINGS, type ManufacturingSettings } from "@/engines/manufacturing";

/** User-editable saw and banding settings; hardware rules stay at their documented defaults. */
export const manufacturingSettingsSchema = z.object({
  kerfMm: z.coerce.number().min(0, "0–20 mm.").max(20, "0–20 mm."),
  trimMm: z.coerce.number().min(0, "0–100 mm.").max(100, "0–100 mm."),
  edgeBandingAllowanceMm: z.coerce.number().min(0, "0–200 mm.").max(200, "0–200 mm."),
});

export type ManufacturingSettingsInput = z.infer<typeof manufacturingSettingsSchema>;

export function toEngineSettings(input: ManufacturingSettingsInput): ManufacturingSettings {
  return {
    ...DEFAULT_MANUFACTURING_SETTINGS,
    cutting: { kerfMm: input.kerfMm, trimMm: input.trimMm },
    edgeBandingAllowanceMm: input.edgeBandingAllowanceMm,
  };
}

export function fromEngineSettings(settings: ManufacturingSettings): ManufacturingSettingsInput {
  return { kerfMm: settings.cutting.kerfMm, trimMm: settings.cutting.trimMm, edgeBandingAllowanceMm: settings.edgeBandingAllowanceMm };
}
