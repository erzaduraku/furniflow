import { isLCorner, isPanel } from "@/engines/cabinet";
import { dot } from "@/features/rooms/calculations/geometry";

import { generateCountertops, underWorktopObjects } from "../layout/countertops";
import { cabinetBox, categoryOf, frame } from "../layout/placement";
import type { Countertop, LayoutDocument, PlacedCabinet } from "../layout/types";

/*
 * Countertops follow the base cabinets automatically: whenever an edit adds, removes, moves, turns or resizes a base
 * cabinet, the countertops are generated again (settings of countertops over the same cabinets are kept by
 * `generateCountertops`). Edits that leave the base cabinets as they were keep the countertops untouched.
 */

/** Footprint of every base cabinet and dishwasher; equal signatures mean the countertop runs cannot have changed. */
export function baseCabinetSignature(layout: LayoutDocument): string {
  const dishwashers = underWorktopObjects(layout).map((o) => `${o.id}:${o.placement.xMm},${o.placement.yMm},${o.placement.rotationDeg}`);
  return layout.cabinets
    .filter((c) => categoryOf(c.config) === "base")
    .map((c) => {
      const b = cabinetBox(c);
      return `${c.id}:${b.origin.x},${b.origin.y},${b.rotationDeg},${b.widthMm},${b.depthMm},${b.topMm}${isLCorner(c.config) ? `,${c.config.depth},${c.config.frontThickness},${c.config.blindCorner?.side}` : ""}`;
    })
    .concat(dishwashers)
    .sort()
    .join("|");
}

/** Panels are part of the row itself: the slab ends with them. */
const isStrip = (c: PlacedCabinet) => Boolean(c.config.filler) && !isPanel(c.config);

/** A filler that comes or goes at the end of a run moves the end of the slab, not the edge at the wall. */
function keepEdges(before: LayoutDocument, after: LayoutDocument, top: Countertop): Countertop {
  const previous = before.countertops.find((t) => t.id === top.id);
  // One that was already made for the new run is right as it is.
  if (!previous || !after.countertops.includes(previous) || previous.placement.rotationDeg !== top.placement.rotationDeg) return top;
  const { u } = frame(top.placement.rotationDeg);
  const ends = (t: Countertop) => {
    const start = dot({ x: t.placement.xMm, y: t.placement.yMm }, u);
    return { left: -start, right: start + t.lengthMm };
  };
  const overhang = { ...top.overhang };
  for (const side of ["left", "right"] as const) {
    const at = side === "left" ? 0 : -1;
    const [was, now] = [previous.cabinetIds.at(at), top.cabinetIds.at(at)];
    const added = !previous.cabinetIds.includes(now ?? "") && after.cabinets.find((c) => c.id === now && isStrip(c));
    const removed = !top.cabinetIds.includes(was ?? "") && before.cabinets.find((c) => c.id === was && isStrip(c));
    const filler = added || removed;
    if (!filler) continue;
    const rest = ends(previous)[side] + previous.overhang[side] - ends(top)[side];
    if (rest <= filler.config.width + previous.overhang[side] + 1) overhang[side] = Math.max(0, Math.round(rest));
  }
  return { ...top, overhang };
}

/** `after` with regenerated countertops when the edit from `before` changed the base cabinets; otherwise `after` itself. */
export function withAutoCountertops(before: LayoutDocument, after: LayoutDocument, makeId: () => string, spacingMm = 0): LayoutDocument {
  if (after === before || baseCabinetSignature(before) === baseCabinetSignature(after)) return after;
  const countertops = generateCountertops(after, makeId, spacingMm).map((top) => keepEdges(before, after, top));
  return JSON.stringify(countertops) === JSON.stringify(after.countertops) ? after : { ...after, countertops };
}
