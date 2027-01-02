import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";

import { DEFAULT_PROFILE_ID } from "./profiles";
import type { CabinetTypeId } from "./schema";
import type { CabinetCategory, CabinetConfig, CabinetSection } from "./types";

/*
 * Cabinet type definitions: defaults and limits per type. Every default value of a new cabinet comes from here.
 * Panel sizes are never stored per type; they are calculated from the configuration by `build.ts`.
 */

type Range = [min: number, max: number];

export type CabinetDefinition = {
  id: CabinetTypeId;
  category: CabinetCategory;
  label: string;
  description: string;
  /** Front kinds a section of this type may use. */
  allowedFronts: CabinetSection["front"][];
  /** rails: front and rear rails instead of a top panel (sink cabinets). */
  top: "panel" | "rails";
  /** Corner cabinets are built as blind-corner units and need `blindCorner`. */
  blindCorner: boolean;
  /** Filler strips have no carcass and need `filler`; they are made from a gap, never picked from a list. */
  filler: boolean;
  /** Short note added to the generated cabinet (assumptions, what is not modelled). */
  note: string | null;
  defaults: { width: number; height: number; depth: number; sections: CabinetSection[]; blindCornerWidth?: number; handle?: CabinetConfig["handle"]["type"] };
};

export const CATEGORY_LIMITS: Record<CabinetCategory, { width: Range; height: Range; depth: Range; label: string }> = {
  base: { width: [150, 1200], height: [600, 1000], depth: [300, 700], label: "Base cabinets" },
  // 600 mm deep wall units: cabinets above a fridge or tall unit.
  wall: { width: [150, 1600], height: [250, 1200], depth: [200, 600], label: "Wall cabinets" },
  tall: { width: [300, 1200], height: [1200, 2600], depth: [300, 700], label: "Tall cabinets" },
};

/** Widths of a filler strip (the gap); height and depth follow its category. */
export const FILLER_WIDTH_RANGE: Range = [20, 300];
/** Width an end panel takes at the end of a row: the thickness of its board. */
export const END_PANEL_WIDTH_RANGE: Range = [10, 50];
export const DISHWASHER_FRONT_WIDTH_RANGE: Range = [450, 600];

const CATEGORY_DEFAULTS: Record<CabinetCategory, { base: CabinetConfig["base"]; height: number; depth: number }> = {
  base: { base: { type: "plinth", height: 150 }, height: 870, depth: 560 },
  wall: { base: { type: "none", height: 0 }, height: 720, depth: 320 },
  tall: { base: { type: "plinth", height: 150 }, height: 2100, depth: 560 },
};

export function section(partial: Partial<CabinetSection> & Pick<CabinetSection, "front">): CabinetSection {
  return {
    height: null,
    doorCount: 0,
    hingeSide: "left",
    drawerCount: 0,
    drawerWeights: null,
    shelfCount: 0,
    partitionCount: 0,
    appliance: null,
    ...partial,
  };
}

const doors = (doorCount: number, shelfCount: number, extra: Partial<CabinetSection> = {}) => section({ front: "doors", doorCount, shelfCount, ...extra });

const DOOR_FRONTS: CabinetSection["front"][] = ["doors", "open"];
/** Base cabinets with doors may also have a drawer above them. */
const DOOR_AND_DRAWER: CabinetSection["front"][] = ["doors", "drawers", "open"];

function def(
  id: CabinetTypeId,
  category: CabinetCategory,
  label: string,
  description: string,
  defaults: Partial<CabinetDefinition["defaults"]> & { width: number; sections: CabinetSection[] },
  options: Partial<Pick<CabinetDefinition, "allowedFronts" | "top" | "blindCorner" | "filler" | "note">> = {},
): CabinetDefinition {
  const c = CATEGORY_DEFAULTS[category];
  return {
    id,
    category,
    label,
    description,
    allowedFronts: options.allowedFronts ?? DOOR_FRONTS,
    top: options.top ?? "panel",
    blindCorner: options.blindCorner ?? false,
    filler: options.filler ?? false,
    note: options.note ?? null,
    defaults: { height: c.height, depth: c.depth, ...defaults },
  };
}

const fillerDef = (id: CabinetTypeId, category: CabinetCategory) =>
  def(id, category, "Mbushës", "Front strip that closes a gap, on a batten.", { width: 50, sections: [doors(1, 0)], handle: "none" }, { allowedFronts: ["doors"], filler: true });

export const CABINET_DEFINITIONS: Record<CabinetTypeId, CabinetDefinition> = {
  base_single_door: def("base_single_door", "base", "Base, single door", "One door with an adjustable shelf.", { width: 450, sections: [doors(1, 1)] }, { allowedFronts: DOOR_AND_DRAWER }),
  base_double_door: def("base_double_door", "base", "Base, double door", "Two doors with an adjustable shelf.", { width: 800, sections: [doors(2, 1)] }, { allowedFronts: DOOR_AND_DRAWER }),
  base_drawer: def(
    "base_drawer",
    "base",
    "Base, drawers",
    "Drawer stack (two to eight drawers).",
    { width: 600, sections: [section({ front: "drawers", drawerCount: 3 })] },
    { allowedFronts: ["drawers"] },
  ),
  base_sink: def(
    "base_sink",
    "base",
    "Base, sink",
    "Doors, no shelf, front and rear rails instead of a top panel.",
    { width: 800, sections: [doors(2, 0, { appliance: "sink" })] },
    { top: "rails", note: "Cut-outs for pipes and drains in the back panel are not defined." },
  ),
  base_open_shelf: def("base_open_shelf", "base", "Base, open shelf", "No front, adjustable shelves.", { width: 600, sections: [section({ front: "open", shelfCount: 1 })], handle: "none" }),
  base_pullout: def(
    "base_pullout",
    "base",
    "Base, pull-out",
    "One full-height front on runners.",
    { width: 300, sections: [section({ front: "drawers", drawerCount: 1 })] },
    { allowedFronts: ["drawers"], note: "The pull-out frame or baskets are a hardware reference; only the front and a drawer box are modelled." },
  ),
  base_corner: def(
    "base_corner",
    "base",
    "Base, blind corner",
    "Blind corner unit: a fixed blind panel where the adjoining run covers it, one door.",
    { width: 1000, sections: [doors(1, 1)], blindCornerWidth: 550 },
    { blindCorner: true, note: "Blind-corner construction only; diagonal corner units are not implemented." },
  ),
  base_l_corner: def(
    "base_l_corner",
    "base",
    "Base, L-shaped corner",
    "Two arms in the corner of two walls, a folding door of two leaves and an L-shaped shelf.",
    { width: 900, sections: [doors(1, 1)], blindCornerWidth: 900 },
    { blindCorner: true, top: "rails", allowedFronts: ["doors"] },
  ),
  base_oven: def(
    "base_oven",
    "base",
    "Base, oven housing",
    "Built-in oven niche under the worktop; add a drawer below when the carcass is high enough.",
    { width: 600, sections: [section({ front: "niche", appliance: "oven" })] },
    { allowedFronts: ["drawers", "niche", "doors", "open"], note: "Oven ventilation openings are not defined." },
  ),
  wall_single_door: def("wall_single_door", "wall", "Wall, single door", "One door with two shelves.", { width: 400, sections: [doors(1, 2)] }),
  wall_double_door: def("wall_double_door", "wall", "Wall, double door", "Two doors with two shelves.", { width: 800, sections: [doors(2, 2)] }),
  wall_floating_shelf: def("wall_floating_shelf", "wall", "Wall, floating shelf", "Thick boards on hidden brackets.", { width: 900, height: 36, depth: 250, sections: [section({ front: "open", shelfCount: 1 })], handle: "none" }, { allowedFronts: ["open"] }),
  wall_open_shelf: def("wall_open_shelf", "wall", "Wall, open shelf", "No front, two shelves.", { width: 600, sections: [section({ front: "open", shelfCount: 2 })], handle: "none" }),
  wall_lift_up: def(
    "wall_lift_up",
    "wall",
    "Wall, lift-up",
    "One lift-up flap (two for a bi-fold).",
    { width: 800, height: 400, sections: [section({ front: "flap", doorCount: 1, shelfCount: 1 })] },
    { allowedFronts: ["flap"], note: "Lift mechanism is a hardware reference; its fixing positions are not defined." },
  ),
  wall_corner: def(
    "wall_corner",
    "wall",
    "Wall, blind corner",
    "Blind corner wall unit with one door.",
    { width: 650, sections: [doors(1, 2)], blindCornerWidth: 350 },
    { blindCorner: true, note: "Blind-corner construction only; L-shaped and diagonal corner units are not implemented." },
  ),
  tall_pantry: def(
    "tall_pantry",
    "tall",
    "Tall, pantry",
    "Lower and upper door with shelves.",
    { width: 600, sections: [doors(1, 3), doors(1, 1, { height: 450 })] },
  ),
  tall_fridge: def(
    "tall_fridge",
    "tall",
    "Tall, integrated fridge",
    "Fridge niche behind a door, storage above.",
    { width: 600, sections: [doors(1, 0, { height: 1225, appliance: "fridge" }), doors(1, 0)] },
    { note: "Fridge niche height follows the appliance's installation instructions; door-on-door fixings are not defined." },
  ),
  tall_oven: def(
    "tall_oven",
    "tall",
    "Tall, oven tower",
    "Drawers below an open oven niche, door above.",
    {
      width: 600,
      sections: [section({ front: "drawers", drawerCount: 2 }), section({ front: "niche", height: 595, appliance: "oven" }), doors(1, 1, { height: 600 })],
    },
    { allowedFronts: ["doors", "drawers", "niche", "open"], note: "Oven ventilation openings are not defined." },
  ),
  tall_storage: def("tall_storage", "tall", "Tall, storage", "Two full-height doors with shelves.", { width: 800, sections: [doors(2, 4)] }, { allowedFronts: ["doors", "drawers", "open"] }),
  base_filler: fillerDef("base_filler", "base"),
  wall_filler: fillerDef("wall_filler", "wall"),
  tall_filler: fillerDef("tall_filler", "tall"),
};

/** Types offered in lists; fillers are created from a gap instead. */
export const CABINET_TYPES = Object.values(CABINET_DEFINITIONS).filter((d) => !d.filler);

export const isFiller = (config: Pick<CabinetConfig, "type">) => CABINET_DEFINITIONS[config.type].filler;

/** An end panel or a dishwasher front: made like a filler, but it closes no gap. */
export const isPanel = (config: Pick<CabinetConfig, "filler">) => config.filler?.kind === "end" || config.filler?.kind === "dishwasher";

export const CONFIG_DEFAULTS = {
  boardThickness: 18,
  backThickness: 8,
  frontThickness: 18,
  handleLength: 160,
  edgeBandingThickness: 1,
  fillerScribe: DEFAULT_FILLER_RULES.scribeMm,
  fillerBattenWidth: DEFAULT_FILLER_RULES.battenMm,
} as const;

/** A complete, valid configuration for a cabinet type, using only the centralized defaults. */
export function createDefaultConfig(type: CabinetTypeId, id: string): CabinetConfig {
  const d = CABINET_DEFINITIONS[type];
  return {
    id,
    type,
    profileId: DEFAULT_PROFILE_ID,
    width: d.defaults.width,
    height: d.defaults.height,
    depth: d.defaults.depth,
    boardThickness: CONFIG_DEFAULTS.boardThickness,
    backThickness: CONFIG_DEFAULTS.backThickness,
    frontThickness: CONFIG_DEFAULTS.frontThickness,
    frontMounting: "overlay",
    base: { ...CATEGORY_DEFAULTS[d.category].base },
    sections: d.defaults.sections.map((s) => ({ ...s, drawerWeights: s.drawerWeights ? [...s.drawerWeights] : null })),
    handle: { type: d.defaults.handle ?? "bar", length: CONFIG_DEFAULTS.handleLength },
    blindCorner: d.blindCorner ? { side: "left", width: d.defaults.blindCornerWidth ?? 400 } : null,
    ...(d.filler ? { filler: { kind: "wall", side: "left", scribe: CONFIG_DEFAULTS.fillerScribe, battenWidth: CONFIG_DEFAULTS.fillerBattenWidth } as const } : {}),
    fillersVersion: 1,
    materials: { body: null, side: null, front: null, door: null, drawerFront: null, back: null, shelf: null, drawerBox: null, drawerBottom: null, handle: null, edgeBanding: null },
    cabinetMaterial: null,
    materialsVersion: 2,
    colors: {},
    hardware: { hinge: null, runner: null, handle: null, legs: null, lift: null, pullout: null },
    edgeBanding: { thickness: CONFIG_DEFAULTS.edgeBandingThickness, carcass: "front", shelves: "front", fronts: "all" },
  };
}
