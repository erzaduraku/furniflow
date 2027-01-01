import { boxesOverlap, validateItem, type RoomContext } from "@/features/furniture/layout/collision";
import { addObject, newRoomObject, objectBox, objectsOf, placementForBox } from "@/features/furniture/layout/objects";
import { countertopBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { getCatalogObject, objectSize } from "@/features/furniture/objects/catalog";

import { pointAt, type RunFrame } from "./run-frame";
import { kitchenRuns } from "./units";

/** Places to sit behind an island. */

const SEAT = "karrige";
const SEAT_PITCH_MM = 550;
/** Seats stand a little away from the cabinets, so that somebody can sit down. */
const SEAT_GAP_MM = 50;
/** Floor that a row of seats takes behind the island. */
export const SEAT_DEPTH_MM = SEAT_GAP_MM + objectSize(getCatalogObject(SEAT)!).depth;

/** Chairs along the back of an island, as many as have room; `rear` is seen from behind and `depthMm` away from them. */
export function withSeats(ctx: RoomContext, layout: LayoutDocument, rear: RunFrame, depthMm: number, seats: number, makeId: () => string): LayoutDocument {
  const entry = getCatalogObject(SEAT)!;
  const { width, depth } = objectSize(entry);
  const count = Math.min(seats, Math.floor(rear.lengthMm / SEAT_PITCH_MM));
  const pitch = rear.lengthMm / Math.max(1, count);
  let next = layout;
  for (let i = 0; i < count; i++) {
    // Turned towards the island.
    const origin = pointAt(rear, pitch * (i + 0.5) + width / 2, depthMm + SEAT_GAP_MM + depth);
    const seat = newRoomObject(SEAT, makeId(), `${entry.name} ${i + 1}`, ctx.doc.ceilingHeightMm, placementForBox(entry, origin, (rear.rotationDeg + 180) % 360, 0));
    const candidate = seat && addObject(next, seat);
    if (seat && candidate && validateItem(ctx, candidate, seat.id).length === 0) next = candidate;
  }
  return next;
}

/** Chairs that stand at an island: they came with it and go with it. */
export function seatsAtIslands(ctx: RoomContext, layout: LayoutDocument): Set<string> {
  const islands = new Set(kitchenRuns(ctx, layout).filter((r) => r.frame.wallId === null).flatMap((r) => r.units.map((u) => u.id)));
  const near = layout.countertops
    .filter((t) => t.cabinetIds.some((id) => islands.has(id)))
    .map((t) => {
      const reach = { front: t.overhang.front + 2 * SEAT_GAP_MM, back: t.overhang.back + 2 * SEAT_GAP_MM, left: 0, right: 0 };
      return { ...countertopBox({ ...t, overhang: reach }), bottomMm: 0 };
    });
  return new Set(
    objectsOf(layout)
      .filter((o) => {
        const box = o.catalogId === SEAT ? objectBox(o) : null;
        return box && near.some((n) => boxesOverlap(n, box));
      })
      .map((o) => o.id),
  );
}
