import { isFloatingShelf, resolveFinishColor, resolveMaterial, type CabinetConfig } from "@/engines/cabinet";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";

import { frontSlot } from "./filler-config";
import { handleOf, withHandle, type HandleId } from "./finishes";
import { isFillerItem } from "./units";

/** Colours of the fronts, cabinet by cabinet. A filler takes the front beside it by itself. */

export const hasFront = (c: PlacedCabinet) => !isFillerItem(c) && (isFloatingShelf(c.config) || c.config.sections.some((s) => s.front !== "open" && s.front !== "niche"));

/** Material the fronts of a cabinet show now: its own or the one of the whole kitchen. */
export const frontMaterial = (layout: LayoutDocument, c: PlacedCabinet) => resolveMaterial({ part: frontSlot(c.config) }, c.config, layout.materialDefaults);

const finishKey = (layout: LayoutDocument, c: PlacedCabinet) => `${frontMaterial(layout, c)}|${resolveFinishColor(c.config, frontSlot(c.config))}`;

/** This cabinet and every other one with the same finish. */
export function sameFinish(layout: LayoutDocument, id: string): string[] {
  const one = layout.cabinets.find((c) => c.id === id);
  if (!one || !hasFront(one)) return [];
  return layout.cabinets.filter((c) => hasFront(c) && finishKey(layout, c) === finishKey(layout, one)).map((c) => c.id);
}

function withFront(config: CabinetConfig, materialId: string | null): CabinetConfig {
  const colors = { ...config.colors };
  delete colors.front;
  delete colors.door;
  delete colors.drawerFront;
  return { ...config, colors, materials: { ...config.materials, front: materialId, door: null, drawerFront: null } };
}

/** The fronts of these cabinets in one material. When that is every front, it becomes the finish of the kitchen. */
export function paintFronts(layout: LayoutDocument, ids: readonly string[], materialId: string): LayoutDocument {
  const chosen = new Set(ids);
  const targets = layout.cabinets.filter((c) => chosen.has(c.id) && hasFront(c));
  if (targets.every((c) => finishKey(layout, c) === `${materialId}|null`)) return layout;
  const everything = targets.length === layout.cabinets.filter(hasFront).length;
  const painted = new Set(targets);
  return {
    ...layout,
    materialDefaults: everything ? { ...layout.materialDefaults, front: materialId } : layout.materialDefaults,
    // A material of the whole cabinet stands over the one of the kitchen, so there the front gets its own.
    cabinets: layout.cabinets.map((c) => (painted.has(c) ? { ...c, config: withFront(c.config, everything && !c.config.cabinetMaterial ? null : materialId) } : c)),
  };
}

export function setHandles(layout: LayoutDocument, ids: readonly string[], handle: HandleId): LayoutDocument {
  const chosen = new Set(ids);
  const targets = new Set(layout.cabinets.filter((c) => chosen.has(c.id) && c.config.handle.type !== "none" && (handleOf(c.config) !== handle || c.config.hardwareStyle?.handle)));
  if (targets.size === 0) return layout;
  return { ...layout, cabinets: layout.cabinets.map((c) => (targets.has(c) ? { ...c, config: withHandle(c.config, handle) } : c)) };
}
