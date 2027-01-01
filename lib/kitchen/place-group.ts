import type { RoomContext } from "@/features/furniture/layout/collision";
import { validateItem } from "@/features/furniture/layout/collision";
import { addObject, newRoomObject, objectsOf, placementForBox } from "@/features/furniture/layout/objects";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { getCatalogObject, objectSize } from "@/features/furniture/objects/catalog";

import { placedCabinet } from "./cabinets";
import { componentName, findComponent } from "./components";
import { DISHWASHER_ITEM, type GroupItem, type GroupRow, type KitchenGroup } from "./components/groups";
import { editKitchen, finishEdit } from "./edit";
import { islandFrame, islandRoom } from "./fit-island";
import { withoutFillers } from "./fillers";
import { DISHWASHER_WIDTH_MM } from "./fittings";
import { KITCHEN_WORDS, LIBRARY_LABELS as L } from "./labels";
import { itemWidth, makeItem, type KitchenItem } from "./library-item";
import { freeFor, hoodsOn, wallKeys, type PlaceOptions } from "./places";
import { freeFrame, placementAt, pointAt, type Interval, type RunFrame } from "./run-frame";
import { findUnit, kitchenRuns, TOUCH_MM } from "./units";

/** Several library cabinets as one change. */

/** An item at its distance from the left end of the group. */
export type GroupPart = { item: KitchenItem; atMm: number };
export type Placed = { layout: LayoutDocument; ids: string[]; /** Names of what had no room. */ dropped: string[] };

const SEAT = "karrige";
const SEAT_PITCH_MM = 550;
/** Seats stand a little away from the cabinets, so that somebody can sit down. */
const SEAT_GAP_MM = 50;

const widthsFor = ({ id, widthMm }: GroupItem) => (id === DISHWASHER_ITEM ? [DISHWASHER_WIDTH_MM] : (findComponent(id)?.widths ?? []).filter((w) => w <= widthMm));
const nameOf = ({ id, widthMm }: GroupItem) => (id === DISHWASHER_ITEM ? KITCHEN_WORDS.kinds.dishwasher : componentName(findComponent(id)!, widthMm).replace(/ \d+$/, ""));

/** The items of a row in widths that fit: first the widest cabinets get narrower, then the optional ones go. */
export function fitRow(items: readonly GroupItem[], freeMm: number): { items: GroupItem[]; dropped: string[] } | null {
  let list = [...items];
  const dropped: string[] = [];
  for (;;) {
    const fitted = list.map((i) => ({ ...i }));
    for (;;) {
      if (fitted.reduce((sum, i) => sum + i.widthMm, 0) <= freeMm + TOUCH_MM) return { items: fitted, dropped };
      const narrower = (i: GroupItem) => Math.max(0, ...widthsFor(i).filter((w) => w < i.widthMm));
      const next = fitted.filter((i) => narrower(i) > 0).sort((a, b) => b.widthMm - a.widthMm)[0];
      if (!next) break;
      next.widthMm = narrower(next);
    }
    const last = list.findLastIndex((i) => i.optional);
    if (last < 0) return null;
    dropped.push(nameOf(list[last]));
    list = list.filter((_, i) => i !== last);
  }
}

const partsOf = (items: readonly GroupItem[], fromMm: number): GroupPart[] => {
  let at = fromMm;
  return items.map(({ id, widthMm }) => {
    const part = { item: { componentId: id, widthMm }, atMm: at };
    at += widthMm;
    return part;
  });
};

/** Inserts the parts one after the other; null when one of them is refused or an earlier one had to make way. */
export function insertParts(ctx: RoomContext, layout: LayoutDocument, key: string, originMm: number, parts: readonly GroupPart[], { makeId, rules }: PlaceOptions): { layout: LayoutDocument; ids: string[] } | null {
  let next = layout;
  const made: { id: string; s: number }[] = [];
  for (const { item, atMm } of parts) {
    const s = Math.round(originMm + atMm);
    const result = editKitchen(ctx, next, { type: "insert", runKey: key, s, item }, makeId, rules);
    if (!result?.selectId) return null;
    next = result.layout;
    made.push({ id: result.selectId, s });
  }
  const runs = kitchenRuns(ctx, next);
  return made.every(({ id, s }) => Math.abs((findUnit(runs, id)?.unit.s ?? Infinity) - s) <= TOUCH_MM) ? { layout: next, ids: made.map((m) => m.id) } : null;
}

const longestFirst = (free: readonly Interval[], nearMm?: number) => {
  const under = (i: Interval) => Number(nearMm !== undefined && nearMm >= i[0] && nearMm <= i[1]);
  return [...free].sort((a, b) => under(b) - under(a) || b[1] - b[0] - (a[1] - a[0]));
};
const sampleOf = (row: GroupRow): KitchenItem => ({ componentId: row.items[0].id, widthMm: row.items[0].widthMm });

export function placeGroup(ctx: RoomContext, layout: LayoutDocument, group: KitchenGroup, options: PlaceOptions): Placed | { reason: string } {
  if (group.place === "island") return placeIsland(ctx, layout, group, options);
  const bare = withoutFillers(layout);
  const runs = kitchenRuns(ctx, bare);
  const walls = wallKeys(ctx, options.prefer, options.nearMm !== undefined);
  for (const wall of walls) {
    const freeOf = (row: GroupRow) => freeFor(ctx, bare, runs, wall, sampleOf(row), options.rules).free;
    if (group.place === "hood") {
      for (const [from, to] of hoodsOn(bare, wall.frame)) {
        const free = freeOf(group.rows[0]);
        const sides = [free.find((f) => Math.abs(f[1] - from) <= TOUCH_MM), free.find((f) => Math.abs(f[0] - to) <= TOUCH_MM)];
        const fitted = sides.map((side, i) => side && fitRow(group.rows[i].items, side[1] - side[0]));
        if (!fitted[0] || !fitted[1]) continue;
        const width = fitted[0].items.reduce((sum, i) => sum + i.widthMm, 0);
        const done = insertParts(ctx, layout, wall.key, 0, [...partsOf(fitted[0].items, from - width), ...partsOf(fitted[1].items, to)], options);
        if (done) return { ...done, dropped: [] };
      }
      continue;
    }
    const [main, ...above] = group.rows;
    for (const [from, to] of longestFirst(freeOf(main), wall.frame.wallId === options.prefer ? options.nearMm : undefined)) {
      const fitted = fitRow(main.items, to - from);
      if (!fitted) continue;
      const length = fitted.items.reduce((sum, i) => sum + i.widthMm, 0);
      const rows = above.map((row) => {
        const over = freeOf(row).map(([a, b]): Interval => [Math.max(a, from), Math.min(b, from + length)]);
        const [place] = longestFirst(over.filter(([a, b]) => b > a));
        const fit = place && fitRow(row.items, place[1] - place[0]);
        return fit ? { parts: partsOf(fit.items, place[0] - from), dropped: fit.dropped } : row.optional ? { parts: [], dropped: row.items.map(nameOf) } : null;
      });
      if (rows.includes(null)) continue;
      const done = insertParts(ctx, layout, wall.key, from, [...partsOf(fitted.items, 0), ...rows.flatMap((r) => r!.parts)], options);
      if (done) return { ...done, dropped: [...fitted.dropped, ...rows.flatMap((r) => r!.dropped)] };
    }
  }
  if (group.place === "hood" && !wallKeys(ctx).some((w) => hoodsOn(bare, w.frame).length)) return { reason: L.needsHood };
  return { reason: group.rows[0].level === "second" ? L.needsUppers : L.noRoom(group.name) };
}

/** A saved group exactly as it was: into the first place where all of it fits. */
export function placeSaved(ctx: RoomContext, layout: LayoutDocument, name: string, parts: readonly GroupPart[], options: PlaceOptions): Placed | { reason: string } {
  const bare = withoutFillers(layout);
  const runs = kitchenRuns(ctx, bare);
  const length = Math.max(...parts.map((p) => p.atMm + itemWidth(p.item)));
  for (const wall of wallKeys(ctx, options.prefer, options.nearMm !== undefined)) {
    const free = freeFor(ctx, bare, runs, wall, parts[0].item, options.rules).free;
    const near = wall.frame.wallId === options.prefer ? options.nearMm : undefined;
    const origins = (near === undefined ? free : longestFirst(free, near)).flatMap(([a, b]) => [a - parts[0].atMm, b - length]);
    for (const origin of new Set(origins.map(Math.floor))) {
      if (origin < 0 || origin + length > wall.frame.lengthMm + TOUCH_MM) continue;
      const done = insertParts(ctx, layout, wall.key, origin, parts, options);
      if (done) return { ...done, dropped: [] };
    }
  }
  return { reason: L.noRoom(name) };
}

function placeIsland(ctx: RoomContext, layout: LayoutDocument, group: KitchenGroup, { makeId, rules, prefer }: PlaceOptions): Placed | { reason: string } {
  const bare = withoutFillers(layout);
  // Two islands would stand in each other's way.
  if (kitchenRuns(ctx, bare).some((r) => r.frame.wallId === null)) return { reason: L.oneIsland };
  const furnished = new Set(kitchenRuns(ctx, bare).filter((r) => r.level === "base").map((r) => r.frame.wallId));
  // In front of a wall with cabinets; in an empty room in front of the longest wall.
  const walls = wallKeys(ctx, prefer).sort((a, b) => Number(furnished.has(b.frame.wallId)) - Number(furnished.has(a.frame.wallId)) || (furnished.size ? 0 : b.frame.lengthMm - a.frame.lengthMm));
  const [front, back] = group.rows;
  for (const { frame: main } of walls) {
    const fitted = fitRow(front.items, islandRoom(main));
    if (!fitted) continue;
    const length = fitted.items.reduce((sum, i) => sum + i.widthMm, 0);
    const behind = back && fitRow(back.items, length);
    if (back && !behind) continue;
    const depthOf = (row: GroupRow) => (findComponent(row.items[0].id)?.depthMm ?? 560) + 18;
    const seatDepth = group.seats ? SEAT_GAP_MM + objectSize(getCatalogObject(SEAT)!).depth : 0;
    const frame = islandFrame(ctx, main, length, back ? depthOf(back) + seatDepth : 0);
    if (!frame) continue;
    const rear = back ? freeFrame(pointAt(frame, length), frame.rotationDeg + 180, length) : null;
    const ids: string[] = [];
    let next: LayoutDocument | null = bare;
    for (const [row, at] of [[fitted.items, frame], [behind?.items ?? [], rear]] as const)
      for (const { item, atMm } of partsOf(row, 0)) {
        const id = makeId();
        const made: ReturnType<typeof makeItem> = next && at ? makeItem(ctx, next, item, id, at, rules) : null;
        next = made && next ? { ...next, cabinets: [...next.cabinets, placedCabinet(made.config, made.name, placementAt(at!, atMm))] } : null;
        ids.push(id);
      }
    const finished = next && finishEdit(ctx, bare, next, makeId);
    const filled = finished && { ...finished, cabinets: [...finished.cabinets, ...layout.cabinets.filter((c) => !bare.cabinets.includes(c))] };
    if (!filled) continue;
    const seated = rear && back && group.seats ? withSeats(ctx, filled, rear, depthOf(back), group.seats, makeId) : filled;
    const missing = (group.seats ?? 0) - (objectsOf(seated).length - objectsOf(filled).length);
    return { layout: seated, ids, dropped: [...fitted.dropped, ...(behind?.dropped ?? []), ...(missing > 0 ? [L.seats(missing)] : [])] };
  }
  return { reason: L.noIsland };
}

/** Chairs along the shallow side of an island, as many as have room. */
function withSeats(ctx: RoomContext, layout: LayoutDocument, rear: RunFrame, depthMm: number, seats: number, makeId: () => string): LayoutDocument {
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
