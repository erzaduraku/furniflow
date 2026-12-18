import { generateCountertops } from "../layout/countertops";
import { cabinetBox, categoryOf } from "../layout/placement";
import type { LayoutDocument } from "../layout/types";

/*
 * Countertops follow the base cabinets automatically: whenever an edit adds, removes, moves, turns or resizes a base
 * cabinet, the countertops are generated again (settings of countertops over the same cabinets are kept by
 * `generateCountertops`). Edits that leave the base cabinets as they were keep the countertops untouched.
 */

/** Footprint of every base cabinet; equal signatures mean the countertop runs cannot have changed. */
export function baseCabinetSignature(layout: Pick<LayoutDocument, "cabinets">): string {
  return layout.cabinets
    .filter((c) => categoryOf(c.config) === "base")
    .map((c) => {
      const b = cabinetBox(c);
      return `${c.id}:${b.origin.x},${b.origin.y},${b.rotationDeg},${b.widthMm},${b.depthMm},${b.topMm}`;
    })
    .sort()
    .join("|");
}

/** `after` with regenerated countertops when the edit from `before` changed the base cabinets; otherwise `after` itself. */
export function withAutoCountertops(before: LayoutDocument, after: LayoutDocument, makeId: () => string, spacingMm = 0): LayoutDocument {
  if (after === before || baseCabinetSignature(before) === baseCabinetSignature(after)) return after;
  const countertops = generateCountertops(after, makeId, spacingMm);
  return JSON.stringify(countertops) === JSON.stringify(after.countertops) ? after : { ...after, countertops };
}
