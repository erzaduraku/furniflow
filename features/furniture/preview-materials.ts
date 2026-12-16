import type { MaterialSlot } from "@/engines/cabinet";

/*
 * Preview finishes for the cabinet viewer until the materials module exists. IDs are what the configuration stores;
 * a real materials table will replace this catalog. Appearance only: no thickness, no prices.
 */

export type PreviewMaterial = { id: string; name: string; category: "melamine" | "decor" | "lacquer" | "hdf"; color: string; roughness: number };

export const PREVIEW_MATERIALS: PreviewMaterial[] = [
  { id: "preview:white", category: "melamine", name: "White melamine", color: "#f4f4f2", roughness: 0.6 },
  { id: "preview:light-grey", category: "melamine", name: "Light grey melamine", color: "#c9cbcc", roughness: 0.6 },
  { id: "preview:anthracite", category: "melamine", name: "Anthracite melamine", color: "#3c4046", roughness: 0.55 },
  { id: "preview:oak", category: "decor", name: "Natural oak decor", color: "#c8a273", roughness: 0.7 },
  { id: "preview:walnut", category: "decor", name: "Walnut decor", color: "#6b4a34", roughness: 0.7 },
  { id: "preview:sage", category: "lacquer", name: "Sage lacquer", color: "#9fb49a", roughness: 0.35 },
  { id: "preview:hdf-white", category: "hdf", name: "White HDF", color: "#ecebe6", roughness: 0.8 },
  { id: "preview:hdf-brown", category: "hdf", name: "Raw HDF", color: "#9c7b57", roughness: 0.9 },
];

/** Shown when a slot has no material selected. */
export const DEFAULT_PREVIEW_COLORS: Record<MaterialSlot, string> = {
  body: "#e7e2d8",
  side: "#e7e2d8",
  front: "#f7f6f2",
  door: "#f7f6f2",
  drawerFront: "#f7f6f2",
  handle: "#8a8f98",
  back: "#d9d2c3",
  shelf: "#e7e2d8",
  drawerBox: "#ddd6c8",
  drawerBottom: "#cfc6b4",
};

export const HARDWARE_PREVIEW_COLOR = "#8a8f98";

const BY_ID = new Map(PREVIEW_MATERIALS.map((m) => [m.id, m]));

export function previewMaterial(id: string | null): PreviewMaterial | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}
