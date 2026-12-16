import type { CabinetConfig, HardwareSlot, MaterialSlot } from "./types";

/*
 * Material references. The engine only carries IDs (no prices, no appearance): a slot without its own material falls
 * back to a related slot, and `null` means "not selected yet" (the viewer then uses a preview material).
 * Changing a material never changes dimensions: thicknesses come from the configuration.
 */

export const MATERIAL_SLOT_LABELS: Record<MaterialSlot, string> = {
  body: "Body",
  front: "Doors and fronts",
  back: "Back panel",
  shelf: "Shelves",
  drawerBox: "Drawer boxes",
  drawerBottom: "Drawer bottoms",
};

export const HARDWARE_SLOT_LABELS: Record<HardwareSlot, string> = {
  hinge: "Hinges",
  runner: "Drawer runners",
  handle: "Handles",
  legs: "Legs",
  lift: "Lift mechanism",
  pullout: "Pull-out mechanism",
};

const FALLBACK: Partial<Record<MaterialSlot, MaterialSlot>> = { shelf: "body", drawerBox: "body", drawerBottom: "back" };

export function resolveMaterialId(config: CabinetConfig, slot: MaterialSlot): string | null {
  const own = config.materials[slot];
  if (own) return own;
  const fallback = FALLBACK[slot];
  return fallback ? resolveMaterialId(config, fallback) : null;
}
