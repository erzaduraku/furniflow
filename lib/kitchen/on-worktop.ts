import { validateItem, type RoomContext } from "@/features/furniture/layout/collision";
import { addObject, objectBox, objectsOf, placementForBox } from "@/features/furniture/layout/objects";
import { boxCenter, countertopBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument, Placement, RoomObject } from "@/features/furniture/layout/types";
import { getCatalogObject, objectSize, type CatalogObject } from "@/features/furniture/objects/catalog";
import { distance } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

import { freeFrame, pointAt } from "./run-frame";
import { kitchenRuns } from "./units";

/** Decor that stands on a worktop, such as a vase. It never decides where cabinets and appliances go. */

const STEP_MM = 50;
/** Distance to the wall behind and to the end of the worktop. */
const EDGE_MM = 50;

export const isWorktopDecor = (entry: Pick<CatalogObject, "category" | "mounting"> | null) => entry?.category === "decor" && entry.mounting === "on-worktop";

/** Places along the back of the worktops, nearest to `near` first; `only` is the wall (or "island") that counts. */
export function worktopPlaces(ctx: RoomContext, layout: LayoutDocument, entry: CatalogObject, near?: Point, only?: string): Placement[] {
  const { width, depth } = objectSize(entry);
  const runs = kitchenRuns(ctx, layout);
  const places = layout.countertops.flatMap((t) => {
    const run = runs.find((r) => r.units.some((u) => t.cabinetIds.includes(u.id)));
    if (only !== undefined && (run?.frame.wallId ?? "island") !== only) return [];
    const box = countertopBox(t);
    const line = freeFrame(box.origin, box.rotationDeg, box.widthMm);
    const inward = run && run.frame.wallId === null ? (box.depthMm - depth) / 2 : EDGE_MM;
    const count = Math.floor((box.widthMm - width - 2 * EDGE_MM) / STEP_MM) + 1;
    return Array.from({ length: Math.max(0, count) }, (_, i) => EDGE_MM + i * STEP_MM).map((s) => ({
      away: near ? distance(pointAt(line, s + width / 2, inward + depth / 2), near) : 0,
      placement: placementForBox(entry, pointAt(line, s, inward), box.rotationDeg, box.topMm),
    }));
  });
  return places.sort((a, b) => a.away - b.away).map((p) => p.placement);
}

/** Puts `object` at the first of `places` where nothing is in its way. */
export function atFirstPlace(ctx: RoomContext, layout: LayoutDocument, object: RoomObject, places: readonly Placement[]): LayoutDocument | null {
  for (const placement of places) {
    const next = addObject(layout, { ...object, placement });
    if (validateItem(ctx, next, object.id).length === 0) return next;
  }
  return null;
}

const decorOf = (layout: LayoutDocument) => objectsOf(layout).filter((o) => isWorktopDecor(getCatalogObject(o.catalogId)));
const withoutObjects = (layout: LayoutDocument, gone: readonly RoomObject[]): LayoutDocument => ({ ...layout, objects: objectsOf(layout).filter((o) => !gone.includes(o)) });

/** Decor that can stand where it stood stays there; the rest goes to the nearest free place. What finds none is left out. */
function putBack(ctx: RoomContext, layout: LayoutDocument, decor: readonly RoomObject[]): LayoutDocument {
  let next = layout;
  const moved: RoomObject[] = [];
  for (const o of decor) {
    const same = atFirstPlace(ctx, next, o, [o.placement]);
    if (same) next = same;
    else moved.push(o);
  }
  for (const o of moved) {
    const box = objectBox(o)!;
    next = atFirstPlace(ctx, next, o, worktopPlaces(ctx, next, getCatalogObject(o.catalogId)!, boxCenter(box))) ?? next;
  }
  return next;
}

/** After a change that did not touch the decor itself: moves what lost its worktop or has something in its way. */
export function settleDecor(ctx: RoomContext, before: LayoutDocument, after: LayoutDocument): LayoutDocument {
  const stood = new Map(decorOf(before).map((o) => [o.id, o]));
  const same = decorOf(after).filter((o) => JSON.stringify(stood.get(o.id)?.placement) === JSON.stringify(o.placement));
  const wrong = (layout: LayoutDocument, o: RoomObject) => validateItem(ctx, layout, o.id).length > 0;
  // What was already wrong before is not this change's to repair.
  const moved = same.filter((o) => wrong(after, o) && !wrong(before, o));
  return moved.length === 0 ? after : putBack(ctx, withoutObjects(after, moved), moved);
}

/**
 * Makes a change as if the worktops were clear and puts the decor back afterwards. What finds no free place on a worktop
 * any more goes away with it.
 */
export function withClearWorktops<T>(ctx: RoomContext, layout: LayoutDocument, make: (clear: LayoutDocument) => T, layoutOf: (made: T) => LayoutDocument | null, put: (made: T, layout: LayoutDocument) => T): T {
  const decor = decorOf(layout);
  if (decor.length === 0) return make(layout);
  const made = make(withoutObjects(layout, decor));
  const changed = layoutOf(made);
  return changed ? put(made, putBack(ctx, changed, decor)) : made;
}
