import { z } from "zod";

import { HANDLE_FINISH_IDS, HANDLE_STYLES, HINGE_TYPES, LEG_TYPES, PLINTH_FINISHES, RUNNER_LOADS, RUNNER_TYPES } from "@/lib/hardware/options";

import { MATERIALS_VERSION, stripLegacyPresetMaterials } from "./materials";

/*
 * Cabinet configuration (Zod). Shape and value ranges only; rules that depend on the cabinet type, the construction
 * profile or derived dimensions are checked in `validation.ts`. Lengths are millimeters.
 */

export const CABINET_TYPE_IDS = [
  "base_single_door",
  "base_double_door",
  "base_drawer",
  "base_sink",
  "base_open_shelf",
  "base_pullout",
  "base_corner",
  "base_l_corner",
  "base_oven",
  "wall_single_door",
  "wall_double_door",
  "wall_open_shelf",
  "wall_floating_shelf",
  "wall_lift_up",
  "wall_corner",
  "tall_pantry",
  "tall_fridge",
  "tall_oven",
  "tall_storage",
  // Filler strips ("mbushës"): one front board and its batten instead of a carcass, one type per zone.
  "base_filler",
  "wall_filler",
  "tall_filler",
] as const;

export type CabinetTypeId = (typeof CABINET_TYPE_IDS)[number];

const length = (min: number, max: number) => z.number().finite().min(min).max(max);
/** External dimensions are whole millimeters (stored as integers). */
const wholeMm = (min: number, max: number) => z.number().int("Must be a whole number of millimeters.").min(min).max(max);
const count = (max: number) => z.number().int().min(0).max(max);
const materialRef = z.string().trim().min(1).max(100).nullable();
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/, "Colour must be #rrggbb (lowercase).");

export const MATERIAL_SLOTS = ["body", "side", "front", "door", "drawerFront", "back", "shelf", "drawerBox", "drawerBottom", "handle"] as const;

/** A horizontal band of the carcass interior, stacked from the bottom; sections are separated by fixed dividers. */
export const sectionSchema = z
  .object({
    /** Clear opening height; null shares the remaining height equally with the other null sections. */
    height: length(1, 3000).nullable(),
    /** doors: hinged doors; drawers; flap: lift-up front(s); open: no front; niche: appliance niche without front. */
    front: z.enum(["doors", "drawers", "flap", "open", "niche"]),
    /** Doors side by side (doors) or stacked flaps (flap). */
    doorCount: count(2),
    hingeSide: z.enum(["left", "right"]),
    drawerCount: count(8),
    /** Relative drawer front heights, bottom to top; null = equal fronts. */
    drawerWeights: z.array(z.number().positive().max(100)).max(8).nullable(),
    shelfCount: count(10),
    partitionCount: count(4),
    /** Appliance housed in this section (notes and validation only). */
    appliance: z.enum(["fridge", "oven", "sink"]).nullable(),
  })
  .superRefine((s, ctx) => {
    if (s.drawerWeights && s.drawerWeights.length !== s.drawerCount) {
      ctx.addIssue({ code: "custom", path: ["drawerWeights"], message: "Give one weight per drawer." });
    }
  });

export const cabinetConfigSchema = z.object({
  id: z.string().trim().min(1).max(100),
  type: z.enum(CABINET_TYPE_IDS),
  /** Card of the kitchen library it was made from (`lib/kitchen/components`); it decides the widths it can have. */
  component: z.string().min(1).max(60).optional(),
  profileId: z.string().min(1),
  /** External width (outside of the sides). */
  width: wholeMm(1, 3000),
  /** Overall height from the floor (or the cabinet bottom for wall units) to the top of the carcass, base included. */
  height: wholeMm(1, 3000),
  /** Carcass depth: rear face to the front edge of the sides (fronts not included). */
  depth: wholeMm(1, 1000),
  boardThickness: length(8, 40),
  backThickness: length(3, 25),
  frontThickness: length(8, 40),
  frontMounting: z.enum(["overlay", "inset"]),
  base: z.object({ type: z.enum(["none", "plinth", "legs"]), height: length(0, 300) }),
  sections: z.array(sectionSchema).min(1).max(6),
  handle: z.object({
    type: z.enum(["none", "bar", "knob", "edge-profile"]),
    /** Bar handles: length along the front. */
    length: length(10, 1500),
    /** Length and number of handles follow each front's width (`length` is then ignored). */
    auto: z.boolean().optional(),
  }),
  /** Choices made on the Hekurishtet screen; missing = what the geometry implies, with workshop defaults. */
  hardwareStyle: z
    .object({
      handle: z.object({ style: z.enum(HANDLE_STYLES), finish: z.enum(HANDLE_FINISH_IDS) }),
      runner: z.object({ type: z.enum(RUNNER_TYPES), softClose: z.boolean(), fullExtension: z.boolean(), loadKg: z.literal(RUNNER_LOADS) }),
      hinge: z.object({ type: z.enum(HINGE_TYPES), softClose: z.boolean() }),
      legs: z.object({ type: z.enum(LEG_TYPES), plinth: z.enum(PLINTH_FINISHES) }),
    })
    .partial()
    .optional(),
  blindCorner: z.object({ side: z.enum(["left", "right"]), width: length(1, 2000) }).nullable(),
  /** Filler types only; `width` is the gap the filler closes. */
  filler: z
    .object({
      /**
       * wall: cabinet to wall (or to the next cabinet); corner: where two runs meet. Panels use the same types:
       * end: board over the visible side at the end of a row; dishwasher: front of a built-in dishwasher.
       */
      kind: z.enum(["wall", "corner", "end", "dishwasher"]),
      /** Side of the filler the wall or corner is on; "between" = cabinets on both sides. For an end panel, the side of the row it covers. */
      side: z.enum(["left", "right", "between"]),
      /** Extra width on the wall side, cut off on site along the wall. */
      scribe: length(0, 100),
      /** Width of the batten that carries the filler. */
      battenWidth: length(20, 200),
    })
    .optional(),
  /** FILLERS_VERSION: designed since fillers are parts. Missing on older cabinets, whose gaps are converted once. */
  fillersVersion: z.literal(1).optional(),
  materials: z.object({
    body: materialRef,
    // Added later: optional so stored configurations without them stay valid (null = use the fallback slot).
    side: materialRef.default(null),
    front: materialRef,
    door: materialRef.default(null),
    drawerFront: materialRef.default(null),
    back: materialRef,
    shelf: materialRef,
    drawerBox: materialRef,
    drawerBottom: materialRef,
    handle: materialRef.default(null),
    edgeBanding: materialRef,
  }),
  /** Cabinet-wide material for the visible boards (fronts, body, sides); a slot's own material still wins. */
  cabinetMaterial: materialRef.default(null),
  /** MATERIALS_VERSION: `materials` holds only explicit choices. Missing on older configurations (cleaned on read). */
  materialsVersion: z.literal(MATERIALS_VERSION).optional(),
  /** Custom finish colours per material slot (lowercase #rrggbb); a missing slot uses the material's colour. */
  colors: z.partialRecord(z.enum(MATERIAL_SLOTS), hexColor).default({}),
  hardware: z.object({
    hinge: materialRef,
    runner: materialRef,
    handle: materialRef,
    legs: materialRef,
    lift: materialRef,
    pullout: materialRef,
  }),
  edgeBanding: z.object({
    thickness: length(0, 3),
    /** Front edges of sides, top, bottom, dividers and partitions. */
    carcass: z.enum(["front", "none"]),
    shelves: z.enum(["front", "none"]),
    fronts: z.enum(["all", "none"]),
  }),
  /**
   * Set while the cabinet is extended to the ceiling: the height and sections it had before, for restoring.
   * Not read by the engine; `height` and `sections` stay the only geometry inputs.
   */
  ceilingExtension: z
    .object({
      originalHeight: wholeMm(1, 3000),
      originalSections: z.array(sectionSchema).min(1).max(6),
      /** Gap kept between the cabinet top and the ceiling. */
      clearance: length(0, 1000),
    })
    .nullable()
    .optional(),
})
  // Every stored configuration is read through this schema: the legacy clean-up happens here, once, for all readers.
  .transform(stripLegacyPresetMaterials);
