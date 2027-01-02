import { boxesOverlap, validateItem, type RoomContext } from "@/features/furniture/layout/collision";
import { addObject, newRoomObject, objectBox, objectsOf, placementForBox } from "@/features/furniture/layout/objects";
import { boxCorners, countertopBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument, Placement, PlanBox } from "@/features/furniture/layout/types";
import { getCatalogObject, objectSize, type CatalogObject } from "@/features/furniture/objects/catalog";
import { distance } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

import { alongOf, freeFrame, inwardOf, pointAt, type RunFrame } from "./run-frame";
import { kitchenRuns } from "./units";

/** What belongs to an island: places to sit behind it and lamps above it. */

const SEAT = "stol-druri-zi";
/** Islands of older kitchens have chairs. */
const OLD_SEAT = "karrige";
const isSeat = (catalogId: string) => catalogId === OLD_SEAT || (getCatalogObject(catalogId)?.atIsland === true && getCatalogObject(catalogId)?.mounting === "floor");
const SEAT_PITCH_MM = 550;
/** Seats stand a little away from the cabinets, so that somebody can sit down. */
const SEAT_GAP_MM = 50;
/** Floor that a row of seats takes behind the island. */
export const SEAT_DEPTH_MM = SEAT_GAP_MM + objectSize(getCatalogObject(SEAT)!).depth;

/** Stools along the back of an island, as many as have room; `rear` is seen from behind and `depthMm` away from them. */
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

/** Seats that stand at an island: they belong to it and go with it. */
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
        const box = isSeat(o.catalogId) ? objectBox(o) : null;
        return box && near.some((n) => boxesOverlap(n, box));
      })
      .map((o) => o.id),
  );
}

const LAMP_PITCH_MM = 600;
/** Worktops this close to each other belong to the same island. */
const SAME_ISLAND_MM = 60;

/** The worktops of every island as one rectangle; an island with two rows is seen from the front of its deeper one. */
function islandBoxes(ctx: RoomContext, layout: LayoutDocument): PlanBox[] {
  const ids = new Set(kitchenRuns(ctx, layout).filter((r) => r.frame.wallId === null).flatMap((r) => r.units.map((u) => u.id)));
  const left = layout.countertops.filter((t) => t.cabinetIds.some((id) => ids.has(id))).sort((a, b) => b.depthMm - a.depthMm).map(countertopBox);
  const out: PlanBox[] = [];
  while (left.length > 0) {
    let box = left.shift()!;
    for (let i = 0; i < left.length; i++) {
      const line = freeFrame(box.origin, box.rotationDeg, box.widthMm);
      const corners = boxCorners(left[i]);
      const along = corners.map((c) => alongOf(line, c));
      const inward = corners.map((c) => inwardOf(line, c));
      const [s0, s1, n0, n1] = [Math.min(...along), Math.max(...along), Math.min(...inward), Math.max(...inward)];
      if (s0 > box.widthMm + SAME_ISLAND_MM || s1 < -SAME_ISLAND_MM || n0 > box.depthMm + SAME_ISLAND_MM || n1 < -SAME_ISLAND_MM) continue;
      const [from, back] = [Math.min(0, s0), Math.min(0, n0)];
      box = { ...box, origin: pointAt(line, from, back), widthMm: Math.max(box.widthMm, s1) - from, depthMm: Math.max(box.depthMm, n1) - back };
      left.splice(i, 1);
      i = -1;
    }
    out.push(box);
  }
  return out;
}

/** Where a stool or a hanging lamp goes at the islands, from the middle outwards or from the point `near`. */
export function islandPlaces(ctx: RoomContext, layout: LayoutDocument, entry: CatalogObject, elevationMm: number, near?: Point): Placement[] {
  const { width, depth } = objectSize(entry);
  const lamp = entry.mounting === "ceiling";
  const places = islandBoxes(ctx, layout).flatMap((box) => {
    const line = freeFrame(box.origin, box.rotationDeg, box.widthMm);
    const middle = box.widthMm / 2;
    const count = Math.max(1, Math.floor(box.widthMm / Math.max(width, lamp ? LAMP_PITCH_MM : SEAT_PITCH_MM)));
    const even = Array.from({ length: count }, (_, i) => (box.widthMm / count) * (i + 0.5));
    const each = Math.max(0, Math.floor((middle - width / 2) / Math.max(width, LAMP_PITCH_MM)));
    // One lamp hangs in the middle, the next ones beside it.
    const spots = lamp ? [...Array.from({ length: 2 * each + 1 }, (_, i) => middle + (i - each) * Math.max(width, LAMP_PITCH_MM)), ...even] : even;
    const inward = lamp ? (box.depthMm - depth) / 2 : -SEAT_GAP_MM - depth;
    return spots.map((s) => ({
      away: near ? distance(pointAt(line, s, box.depthMm / 2), near) : Math.abs(s - middle),
      placement: placementForBox(entry, pointAt(line, s - width / 2, inward), box.rotationDeg, elevationMm),
    }));
  });
  return places.sort((a, b) => a.away - b.away).map((p) => p.placement);
}
