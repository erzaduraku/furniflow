import { z } from "zod";

import type { NewCabinetDefaults } from "./new-cabinets";

/** Workshop rules for fillers (`workshop_settings.hardware_rules.fillers`); these are the defaults. */
export type FillerRules = {
  /** Smaller gaps are ordinary installation tolerance. */
  ignoreBelowMm: number;
  /** Smallest strip that can be made; a gap below it gets a warning instead of a filler. */
  minMm: number;
  /** Above it a narrow cabinet or a shelf is the better choice. */
  maxMm: number;
  /** Extra width on the wall side, cut to the wall on site. */
  scribeMm: number;
  /** Width of a corner filler: doors and drawers must clear the handles of the other run. */
  cornerMm: number;
  battenMm: number;
  screws: number;
  /** Not about fillers: the firm's legs and edging travel with the rules to every place that makes a cabinet. */
  newCabinets?: NewCabinetDefaults;
};

export const DEFAULT_FILLER_RULES: FillerRules = { ignoreBelowMm: 3, minMm: 20, maxMm: 150, scribeMm: 10, cornerMm: 50, battenMm: 60, screws: 4 };

const stored = z.object({
  ignoreBelowMm: z.number().int().min(0).max(20),
  minMm: z.number().int().min(20).max(100),
  maxMm: z.number().int().min(100).max(300),
  scribeMm: z.number().int().min(0).max(50),
  cornerMm: z.number().int().min(20).max(150),
  battenMm: z.number().int().min(20).max(200),
  screws: z.number().int().min(1).max(20),
});

/** Stored rules over the defaults; undefined when nothing valid is stored. */
export function readFillerRules(value: unknown): FillerRules | undefined {
  const parsed = stored.partial().safeParse(value);
  if (!parsed.success) return undefined;
  const given = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  return Object.keys(given).length ? { ...DEFAULT_FILLER_RULES, ...given } : undefined;
}

export type GapClass = "none" | "small" | "filler" | "wide";

export function classifyGap(gapMm: number, rules: FillerRules = DEFAULT_FILLER_RULES): GapClass {
  if (gapMm < rules.ignoreBelowMm) return "none";
  if (gapMm < rules.minMm) return "small";
  return gapMm <= rules.maxMm ? "filler" : "wide";
}
