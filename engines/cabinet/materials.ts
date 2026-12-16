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
