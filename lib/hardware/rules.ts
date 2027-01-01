import { z } from "zod";

import { readFillerRules, type FillerRules } from "@/lib/kitchen/filler-rules";
import { readNewCabinetDefaults, type NewCabinetDefaults } from "@/lib/kitchen/new-cabinets";

/** Workshop rules for choosing hardware (`workshop_settings.hardware_rules`); these are the defaults. */
export type ChoiceRules = {
  /** Bar handle length by front width; the last row (null) covers wider fronts. */
  handleLengths: readonly { maxFrontWidth: number | null; lengthMm: number }[];
  /** Fronts at least this wide get two handles. */
  twoHandlesFromMm: number;
  /** Legs per cabinet standing on the floor, by width. */
  legs: readonly { maxWidth: number | null; count: number }[];
};

export const DEFAULT_CHOICE_RULES: ChoiceRules = {
  handleLengths: [
    { maxFrontWidth: 400, lengthMm: 128 },
    { maxFrontWidth: 600, lengthMm: 160 },
    { maxFrontWidth: 900, lengthMm: 192 },
    { maxFrontWidth: null, lengthMm: 320 },
  ],
  twoHandlesFromMm: 1000,
  legs: [
    { maxWidth: 600, count: 4 },
    { maxWidth: null, count: 6 },
  ],
};

const hingeRow = z.object({ maxDoorHeight: z.number().positive().nullable(), count: z.number().int().min(1).max(10) });

const stored = z.object({
  handleLengths: z.array(z.object({ maxFrontWidth: z.number().positive().nullable(), lengthMm: z.number().int().positive() })).min(1),
  twoHandlesFromMm: z.number().int().positive(),
  legs: z.array(z.object({ maxWidth: z.number().positive().nullable(), count: z.number().int().min(1).max(12) })).min(1),
  hinges: z.array(hingeRow).min(1),
});

/** Stored rules over the defaults; anything missing or invalid keeps its default. Hinges and fillers stay undefined unless set. */
export function readHardwareRules(value: unknown): { choice: ChoiceRules; hinges?: z.infer<typeof hingeRow>[]; fillers?: FillerRules; newCabinets?: NewCabinetDefaults } {
  const source = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const pick = <K extends keyof typeof stored.shape>(key: K) => {
    const parsed = stored.shape[key].safeParse(source[key]);
    return parsed.success ? (parsed.data as z.infer<(typeof stored.shape)[K]>) : undefined;
  };
  const hinges = pick("hinges");
  const fillers = readFillerRules(source.fillers);
  const newCabinets = readNewCabinetDefaults(source.newCabinets);
  return {
    choice: {
      handleLengths: pick("handleLengths") ?? DEFAULT_CHOICE_RULES.handleLengths,
      twoHandlesFromMm: pick("twoHandlesFromMm") ?? DEFAULT_CHOICE_RULES.twoHandlesFromMm,
      legs: pick("legs") ?? DEFAULT_CHOICE_RULES.legs,
    },
    ...(hinges ? { hinges } : {}),
    ...(fillers ? { fillers } : {}),
    ...(newCabinets ? { newCabinets } : {}),
  };
}

export const handleLengthFor = (frontWidthMm: number, rules: ChoiceRules = DEFAULT_CHOICE_RULES) =>
  (rules.handleLengths.find((r) => r.maxFrontWidth === null || frontWidthMm <= r.maxFrontWidth) ?? rules.handleLengths.at(-1)!).lengthMm;

export const handlesPerFront = (frontWidthMm: number, rules: ChoiceRules = DEFAULT_CHOICE_RULES) =>
  frontWidthMm >= rules.twoHandlesFromMm ? 2 : 1;

export const legsFor = (cabinetWidthMm: number, rules: ChoiceRules = DEFAULT_CHOICE_RULES) =>
  (rules.legs.find((r) => r.maxWidth === null || cabinetWidthMm <= r.maxWidth) ?? rules.legs.at(-1)!).count;
