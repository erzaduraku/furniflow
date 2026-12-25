import type { HandleId, SwatchId, WorktopId } from "@/lib/kitchen/finishes";

/** Ready-made kitchens as data. All lengths in millimetres; modules run left → right seen from the front. */

export type KitchenShape = "row" | "l" | "u" | "island";

export type ModuleRole = "corner" | "sink" | "dishwasher" | "hob" | "cooktop" | "drawer" | "door" | "fridge" | "oven" | "tall";

export type TemplateModule = {
  role: ModuleRole;
  minMm: number;
  preferredMm: number;
  maxMm: number;
  /** May be left out when the wall is too short. */
  optional?: boolean;
};

/** `main` is the wall with the corner cabinets; `left`/`right` meet it at its left/right end. */
export type RunSide = "main" | "left" | "right" | "island";

export type TemplateRun = { side: RunSide; modules: TemplateModule[]; uppers: boolean };

export type KitchenTemplate = {
  id: string;
  shape: KitchenShape;
  name: string;
  detail: string;
  fronts: SwatchId;
  worktop: WorktopId;
  handle: HandleId;
  runs: TemplateRun[];
};

/** Widths change in steps of 50 mm. */
export const WIDTH_STEP_MM = 50;
