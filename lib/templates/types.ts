import type { HandleId, SwatchId, WorktopId } from "@/lib/kitchen/finishes";

/** Ready-made kitchens as data. All lengths in millimetres; modules run left → right seen from the front. */

export type KitchenShape = "row" | "l" | "u" | "island";

export type ModuleRole = "corner" | "sink" | "dishwasher" | "hob" | "cooktop" | "drawer" | "door" | "fridge" | "oven" | "tall";

export type TemplateModule = {
  role: ModuleRole;
  minMm: number;
  preferredMm: number;
  maxMm: number;
  /** A card of "Shto" that is built here instead of the workshop's usual cabinet for the role. */
  component?: string;
  /** The only widths it is made in; without them every step between the limits. */
  widths?: readonly number[];
  /** May be left out when the wall is too short. */
  optional?: boolean;
};

/** `main` is the wall with the corner cabinets; `left`/`right` meet it at its left/right end. */
export type RunSide = "main" | "left" | "right" | "island";

/** Upper cabinets with doors, with one lifting door each, or open shelves in their place. */
export type UpperStyle = "doors" | "lift" | "shelves";

export type TemplateRun = { side: RunSide; modules: TemplateModule[]; uppers: false | UpperStyle; /** Places behind an island, under a deeper worktop. */ seats?: number };

/** How a kitchen looks, for the filter of the cards. */
export type KitchenLook = "light" | "wood" | "dark" | "color" | "two";

/** A second colour for a part of the kitchen. */
export type Accent = { fronts: SwatchId; on: "upper" | "tall" | "island" };

export type KitchenTemplate = {
  id: string;
  shape: KitchenShape;
  name: string;
  detail: string;
  fronts: SwatchId;
  worktop: WorktopId;
  handle: HandleId;
  looks: readonly KitchenLook[];
  accent?: Accent;
  runs: TemplateRun[];
};

/** Widths change in steps of 50 mm. */
export const WIDTH_STEP_MM = 50;
