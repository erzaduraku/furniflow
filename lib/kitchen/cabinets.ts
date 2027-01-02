import { CABINET_DEFINITIONS, createDefaultConfig, createPresetConfig, isFiller, section, WORKSHOP_PROFILE_ID, type CabinetConfig, type CabinetTypeId } from "@/engines/cabinet";
import type { PlacedCabinet, Placement } from "@/features/furniture/layout/types";
import type { ModuleRole } from "@/lib/templates/types";

import { componentName, componentOf, findComponent, type KitchenComponent } from "./components";
import { DEFAULT_FILLER_RULES } from "./filler-rules";
import { KITCHEN_WORDS as W } from "./labels";
import { BASE_HEIGHT_MM, STANDARD_LEG_MM } from "./leg-limits";

export { BASE_BOX_MM, BASE_HEIGHT_MM } from "./leg-limits";

/** Turns kitchen modules into the workshop's cabinet configurations. */

export const WORKTOP_THICKNESS_MM = 38;
/** Carcass depth 560 mm plus the 18 mm front. */
export const BASE_DEPTH_MM = 578;
/** The covered part of a blind corner cabinet: the neighbouring run starts here, a corner filler away from its fronts. */
export const cornerOffset = (cornerMm: number) => BASE_DEPTH_MM + cornerMm;
export const CORNER_OFFSET_MM = cornerOffset(DEFAULT_FILLER_RULES.cornerMm);
export const TALL_HEIGHT_MM = 2400;
export const UPPER_ELEVATION_MM = 1400;
export const UPPER_HEIGHT_MM = 720;
export const UPPER_DEPTH_MM = 338;
/** The same for upper cabinets. */
export const upperCornerOffset = (cornerMm: number) => UPPER_DEPTH_MM + cornerMm;
export const UPPER_CORNER_OFFSET_MM = upperCornerOffset(DEFAULT_FILLER_RULES.cornerMm);
/** Widest single door; wider cabinets get two. */
const SINGLE_DOOR_MAX_MM = 600;
const FRIDGE_NICHE_MM = 1780;
/** What the fridge and oven cabinets need above their legs; in a low room long legs get shorter for it. */
const MIN_TALL_BOX_MM = 2050;

export type CabinetKind = Exclude<ModuleRole, "dishwasher"> | "open";

export type BuildOptions = { baseHeightMm: number; ceilingMm: number; cornerSide?: "left" | "right"; cornerOffsetMm?: number; /** Legs of tall cabinets; base cabinets get theirs from the height. */ legHeightMm?: number };

export const doorsFor = (width: number) => (width > SINGLE_DOOR_MAX_MM ? 2 : 1);

function workshopConfig(type: CabinetTypeId, id: string): CabinetConfig {
  const c = createDefaultConfig(type, id);
  return { ...c, profileId: WORKSHOP_PROFILE_ID, backThickness: 3, handle: { ...c.handle, type: c.handle.type === "none" ? "none" : "edge-profile" } };
}

/** Legs get shorter when the worktop has to fit under a low window. */
export function withBaseHeight(config: CabinetConfig, heightMm: number): CabinetConfig {
  const delta = heightMm - config.height;
  return delta === 0 ? config : { ...config, height: heightMm, base: { ...config.base, height: config.base.height + delta } };
}

function baseConfig(kind: CabinetKind, id: string, width: number, o: BuildOptions): CabinetConfig {
  const preset = (presetId: string) => createPresetConfig(presetId, id)!;
  const sized = (c: CabinetConfig) => withBaseHeight({ ...c, width }, o.baseHeightMm);
  switch (kind) {
    case "corner": {
      const c = sized(preset("kendi-120"));
      return { ...c, blindCorner: { side: o.cornerSide ?? "left", width: o.cornerOffsetMm ?? CORNER_OFFSET_MM } };
    }
    case "sink":
      return sized({ ...preset("kutia-llavamanit"), sections: [section({ front: "doors", doorCount: doorsFor(width), appliance: "sink" })] });
    case "hob":
      return sized(preset("kuti-furres-poshte"));
    case "drawer":
      return sized(preset("kutia-fiokeve-3"));
    case "open": {
      const c = preset("kutia-baze");
      return sized({ ...c, type: "base_open_shelf", handle: { ...c.handle, type: "none" }, sections: [section({ front: "open", shelfCount: 1 })] });
    }
    default:
      return sized({ ...preset("kutia-baze"), type: doorsFor(width) === 2 ? "base_double_door" : "base_single_door", sections: [section({ front: "doors", doorCount: doorsFor(width), shelfCount: 1 })] });
  }
}

export const tallHeight = (ceilingMm: number) => Math.min(TALL_HEIGHT_MM, Math.floor((ceilingMm - 50) / 10) * 10);

function tallConfig(kind: "fridge" | "oven" | "tall", id: string, width: number, { ceilingMm, legHeightMm = STANDARD_LEG_MM }: BuildOptions): CabinetConfig {
  const height = tallHeight(ceilingMm);
  const base: CabinetConfig["base"] = { type: "legs", height: Math.min(legHeightMm, Math.max(STANDARD_LEG_MM, height - MIN_TALL_BOX_MM)) };
  if (kind === "oven") return { ...createPresetConfig("kutia-furres", id)!, width, height, base };
  if (kind === "fridge") {
    const c = createPresetConfig("kutia-frigoriferit", id)!;
    return { ...c, width, height, base, sections: [section({ front: "doors", doorCount: 1, height: FRIDGE_NICHE_MM, appliance: "fridge" }), section({ front: "doors", doorCount: 1 })] };
  }
  return { ...workshopConfig("tall_pantry", id), width, height, base };
}

/** The component as the workshop builds it, before it is fitted to a room. */
export function componentConfig(c: KitchenComponent, id: string, widthMm: number, heightMm?: number): CabinetConfig {
  const type = c.type(widthMm);
  const config = createDefaultConfig(type, id);
  const { category } = CABINET_DEFINITIONS[type];
  const height = heightMm ?? c.heights?.[0] ?? (category === "base" ? BASE_HEIGHT_MM : config.height);
  return {
    ...config,
    component: c.id,
    profileId: WORKSHOP_PROFILE_ID,
    width: widthMm,
    height,
    depth: c.depthMm ?? config.depth,
    backThickness: 3,
    base: { ...(c.base ?? (category === "wall" ? { type: "none", height: 0 } : { type: "legs", height: 100 })) },
    sections: c.sections(widthMm, height).map((s) => ({ ...s })),
    handle: { ...config.handle, type: config.handle.type === "none" ? "none" : "edge-profile" },
  };
}

/** A ready-made kitchen's own card in this room: on the legs and as high as its row. */
function cardConfig(c: KitchenComponent, id: string, width: number, o: BuildOptions): CabinetConfig {
  if (CABINET_DEFINITIONS[c.type(width)].category === "base") return withBaseHeight(componentConfig(c, id, width), o.baseHeightMm);
  const { height, base } = tallConfig("tall", id, width, o);
  const config = componentConfig(c, id, width, Math.min(c.heights?.[0] ?? height, height));
  return c.base ? config : { ...config, base };
}

export function kitchenConfig(kind: CabinetKind, id: string, width: number, o: BuildOptions, component?: string): CabinetConfig {
  const own = findComponent(component);
  if (own) return cardConfig(own, id, width, o);
  return kind === "fridge" || kind === "oven" || kind === "tall" ? tallConfig(kind, id, width, o) : baseConfig(kind, id, width, o);
}

export function upperConfig(id: string, width: number, heightMm: number, cornerSide: "left" | "right" | null, cornerOffsetMm = UPPER_CORNER_OFFSET_MM, component?: string): CabinetConfig {
  const own = findComponent(component);
  if (own && !cornerSide) return componentConfig(own, id, width, heightMm);
  const shelfCount = heightMm > 500 ? 2 : 1;
  if (cornerSide) {
    return { ...workshopConfig("wall_corner", id), width, height: heightMm, blindCorner: { side: cornerSide, width: cornerOffsetMm }, sections: [section({ front: "doors", doorCount: 1, shelfCount })] };
  }
  const doorCount = doorsFor(width);
  return { ...workshopConfig(doorCount === 2 ? "wall_double_door" : "wall_single_door", id), width, height: heightMm, sections: [section({ front: "doors", doorCount, shelfCount })] };
}

/** What a stored cabinet is in the kitchen, from its type. */
export function kindOf(config: CabinetConfig): CabinetKind | "upper" | "filler" {
  if (isFiller(config)) return "filler";
  const own = componentOf(config)?.kind;
  if (own) return own;
  switch (config.type) {
    case "base_corner":
    case "base_l_corner":
      return "corner";
    case "base_sink":
      return "sink";
    case "base_oven":
      return "hob";
    case "base_drawer":
    case "base_pullout":
      return "drawer";
    case "base_open_shelf":
      return "open";
    case "tall_fridge":
      return "fridge";
    case "tall_oven":
      return "oven";
    case "tall_pantry":
    case "tall_storage":
      return "tall";
    default:
      return config.type.startsWith("wall_") ? "upper" : "door";
  }
}

const cm = (mm: number) => String(Math.round(mm / 10));

/** "Sirtarë 60": the short label on plans, also the cabinet's name. */
export function moduleName(kind: CabinetKind | "upper" | "dishwasher", widthMm: number): string {
  return kind === "corner" ? W.kinds.corner : `${W.kinds[kind]} ${cm(widthMm)}`;
}

/** The same for a module of a ready-made kitchen, by the name of its card when it has one. */
export function templateModuleName({ role, component }: { role: ModuleRole; component?: string }, widthMm: number): string {
  const own = findComponent(component);
  return own ? componentName(own, widthMm) : moduleName(role, widthMm);
}

export function placedCabinet(config: CabinetConfig, name: string, placement: Placement): PlacedCabinet {
  return { id: config.id, name, config, placement, allowOverlap: false };
}
