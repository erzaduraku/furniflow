import { WORKSHOP_PROFILE_ID } from "./profiles";
import type { CabinetConfig, HardwareSlot, MaterialSlot } from "./types";

/*
 * Material references. The engine only carries IDs (no prices, no appearance): a slot without its own material falls
 * back to a related slot, and `null` means "not selected yet" (the viewer then uses a preview material).
 * Changing a material never changes dimensions: thicknesses come from the configuration.
 */

export const MATERIAL_SLOT_LABELS: Record<MaterialSlot, string> = {
  body: "Cabinet body",
  side: "Side panels",
  front: "All fronts",
  door: "Doors and flaps",
  drawerFront: "Drawer fronts",
  back: "Back panel",
  shelf: "Shelves",
  drawerBox: "Drawer boxes",
  drawerBottom: "Drawer bottoms",
  handle: "Handles",
};

export const HARDWARE_SLOT_LABELS: Record<HardwareSlot, string> = {
  hinge: "Hinges",
  runner: "Drawer runners",
  handle: "Handles",
  legs: "Legs",
  lift: "Lift mechanism",
  pullout: "Pull-out mechanism",
};

export const MATERIAL_FALLBACK: Partial<Record<MaterialSlot, MaterialSlot>> = {
  side: "body",
  door: "front",
  drawerFront: "front",
  shelf: "body",
  drawerBox: "body",
  drawerBottom: "back",
};

/** The workshop's boards: the last fallback of every carcass slot (preview catalog IDs). */
export const WORKSHOP_MATERIALS = {
  body: "punetoria:iverica-bardhe",
  back: "punetoria:lesonit",
  shelf: "punetoria:iverica-bardhe",
} as const;

/** The workshop's edge band, used while a cabinet has no own one. */
export const WORKSHOP_EDGE_BANDING = "punetoria:kant-abs-1";

const WORKSHOP_DEFAULT: Partial<Record<MaterialSlot, string>> = {
  body: WORKSHOP_MATERIALS.body,
  side: WORKSHOP_MATERIALS.body,
  shelf: WORKSHOP_MATERIALS.shelf,
  drawerBox: WORKSHOP_MATERIALS.body,
  back: WORKSHOP_MATERIALS.back,
  drawerBottom: WORKSHOP_MATERIALS.back,
};

/** Room-wide defaults ("Materialet e kuzhinës"), stored in rooms.material_defaults. */
export const ROOM_MATERIAL_KEYS = ["front", "body", "countertop", "handle", "plinth", "wall", "floor"] as const;
export type RoomMaterialKey = (typeof ROOM_MATERIAL_KEYS)[number];
export type RoomMaterialDefaults = Partial<Record<RoomMaterialKey, string>>;

/** Which room default a cabinet slot falls back to (back panels and drawer bottoms only use the workshop board). */
const ROOM_KEY_OF_SLOT: Partial<Record<MaterialSlot, RoomMaterialKey>> = {
  front: "front",
  door: "front",
  drawerFront: "front",
  body: "body",
  side: "body",
  shelf: "body",
  drawerBox: "body",
  handle: "handle",
};

/** Visible slots that a cabinet-wide material ("cabinetMaterial") paints; interior boards and handles keep theirs. */
const CABINET_OVERRIDE_SLOTS: ReadonlySet<MaterialSlot> = new Set(["front", "door", "drawerFront", "body", "side"]);

export type MaterialTarget =
  /** A cabinet part: its overrides live in the cabinet configuration. */
  | { part: MaterialSlot | "plinth" }
  /** A room item with its own stored override (countertop.material_id); wall and floor only have room defaults. */
  | { part: "countertop" | "wall" | "floor"; materialId?: string | null };

/** Part-level override of a slot: the slot's own material or the one inherited along MATERIAL_FALLBACK (door → front). */
function partOverride(config: CabinetConfig, slot: MaterialSlot): string | null {
  for (let s: MaterialSlot | undefined = slot; s; s = MATERIAL_FALLBACK[s]) {
    const own = config.materials[s];
    if (own) return own;
  }
  return null;
}

/** Marks configurations whose `materials` hold only explicit choices (see stripLegacyPresetMaterials). */
export const MATERIALS_VERSION = 2;

type LegacyCheck = { profileId: string; materialsVersion?: typeof MATERIALS_VERSION; materials: Partial<Record<MaterialSlot, string | null>> };

/**
 * One-time clean-up when a stored configuration is read: workshop presets used to write the workshop boards into
 * `materials` (body/back/shelf). Those copies are not choices and would hide the room default, so a configuration
 * without the MATERIALS_VERSION marker loses exactly those values; the marker then keeps later, explicit choices of
 * the same boards. Applied by cabinetConfigSchema, so every reader (editor, manufacturing, snapshots) agrees.
 */
export function stripLegacyPresetMaterials<T extends LegacyCheck>(config: T): T {
  if (config.materialsVersion === MATERIALS_VERSION) return config;
  const materials = { ...config.materials };
  if (config.profileId === WORKSHOP_PROFILE_ID) {
    for (const slot of ["body", "back", "shelf"] as const) if (materials[slot] === WORKSHOP_MATERIALS[slot]) materials[slot] = null;
  }
  return { ...config, materials, materialsVersion: MATERIALS_VERSION };
}

/**
 * THE material rule, shared by the 2D/3D preview, cut list, production order and quotation (all of them read the
 * materialId the engine puts on each part, or call this directly for countertops):
 *   part override > cabinet override > room default > workshop default.
 * The plinth has no part override of its own (it is cut from the body slot): room "plinth" (Bazamenti) > whatever the
 * cabinet body resolves to (body choice > cabinet override > room "body" > workshop board).
 */
export function resolveMaterial(target: MaterialTarget, cabinet: CabinetConfig | null, room?: RoomMaterialDefaults | null): string | null {
  const { part } = target;
  if (part === "countertop" || part === "wall" || part === "floor") {
    return ("materialId" in target ? target.materialId : null) || room?.[part] || null;
  }
  if (part === "plinth") {
    return room?.plinth || resolveMaterial({ part: "body" }, cabinet, room);
  }
  const own = cabinet ? partOverride(cabinet, part) : null;
  if (own) return own;
  if (cabinet?.cabinetMaterial && CABINET_OVERRIDE_SLOTS.has(part)) return cabinet.cabinetMaterial;
  const roomKey = ROOM_KEY_OF_SLOT[part];
  const fromRoom = roomKey ? room?.[roomKey] : undefined;
  if (fromRoom) return fromRoom;
  return WORKSHOP_DEFAULT[part] ?? null;
}

export function resolveMaterialId(config: CabinetConfig, slot: MaterialSlot): string | null {
  const own = config.materials[slot];
  if (own) return own;
  const fallback = MATERIAL_FALLBACK[slot];
  return fallback ? resolveMaterialId(config, fallback) : null;
}

/**
 * Custom colour of a slot. A slot inherits its fallback's colour only while it has neither its own material nor its own
 * colour, so giving doors their own material never picks up the body colour.
 */
export function resolveFinishColor(config: CabinetConfig, slot: MaterialSlot): string | null {
  const own = config.colors[slot];
  if (own) return own;
  if (config.materials[slot]) return null;
  const fallback = MATERIAL_FALLBACK[slot];
  return fallback ? resolveFinishColor(config, fallback) : null;
}
