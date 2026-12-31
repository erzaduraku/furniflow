import type { RoomContext } from "@/features/furniture/layout/collision";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";

import { BASE_HEIGHT_MM, WORKTOP_THICKNESS_MM } from "./cabinets";

/** The height of the upper row, measured from the worktop. */

/** Least room between the worktop and the upper cabinets. To be confirmed by the workshop. */
export const MIN_OVER_WORKTOP_MM = 400;
export const LIFT_STEP_MM = 10;

/** Top of the worktop above the floor. */
export function worktopTop(layout: LayoutDocument): number {
  const base = layout.cabinets.filter((c) => categoryOf(c.config) === "base");
  return Math.max(...(base.length ? base.map((c) => c.placement.elevationMm + c.config.height) : [BASE_HEIGHT_MM])) + (layout.countertops[0]?.thicknessMm ?? WORKTOP_THICKNESS_MM);
}

/** The upper cabinets, on every wall, that hang as high as this one. */
export function upperRowOf(layout: LayoutDocument, id: string): PlacedCabinet[] {
  const one = layout.cabinets.find((c) => c.id === id && categoryOf(c.config) === "wall");
  return one ? layout.cabinets.filter((c) => categoryOf(c.config) === "wall" && c.placement.elevationMm === one.placement.elevationMm) : [];
}

/** Lowest and highest place of the row's lower edge. */
export function liftLimits(ctx: RoomContext, layout: LayoutDocument, id: string): [min: number, max: number] {
  return [worktopTop(layout) + MIN_OVER_WORKTOP_MM, ctx.doc.ceilingHeightMm - Math.max(0, ...upperRowOf(layout, id).map((c) => c.config.height))];
}

export function liftUppers(ctx: RoomContext, layout: LayoutDocument, id: string, elevationMm: number): LayoutDocument | null {
  const row = new Set(upperRowOf(layout, id));
  const [min, max] = liftLimits(ctx, layout, id);
  if (row.size === 0 || !Number.isInteger(elevationMm) || elevationMm < min || elevationMm > max) return null;
  return { ...layout, cabinets: layout.cabinets.map((c) => (row.has(c) ? { ...c, placement: { ...c.placement, elevationMm } } : c)) };
}
