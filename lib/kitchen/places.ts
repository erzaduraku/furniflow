import { isFloatingShelf } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { validateItem } from "@/features/furniture/layout/collision";
import { addObject, newRoomObject, nextObjectName, objectBox, objectsOf, snapObject } from "@/features/furniture/layout/objects";
import { DEFAULT_SNAP } from "@/features/furniture/layout/snapping";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { getCatalogObject, objectSize } from "@/features/furniture/objects/catalog";
import type { Point } from "@/features/rooms/types";

import { editKitchen, rowKey, type EditResult } from "./edit";
import type { FillerRules } from "./filler-rules";
import { withoutFillers } from "./fillers";
import type { MakeId } from "./fittings";
import { lCornerPlaces } from "./l-corner";
import { fitsIsland, isCornerItem, isDishwasher, isLCornerItem, itemLevel, itemWidth, makeItem, type KitchenItem } from "./library-item";
import { atFirstPlace, isWorktopDecor, worktopPlaces } from "./on-worktop";
import { wallsByName } from "./room-shapes";
import { boxInterval, freeSegments, pointAt, wallRunFrame, type Interval, type RunFrame } from "./run-frame";
import { carriedBy } from "./second-row";
import { islandPlaces } from "./seats";
import { blockedOn, kitchenRuns, panelsOn, TOUCH_MM, unitEnd, type KitchenRun } from "./units";

/** Where something from the library can go without moving what already stands there. */

export type PlaceOptions = { makeId: MakeId; rules: FillerRules; /** The wall (or "island") that is looked at now; it is tried first. */ prefer?: string | null; /** Let go here on that wall: only that wall counts, and the free stretch under it comes first. */ nearMm?: number; /** The same place as a point of the room. */ near?: Point };

/** Every wall, the one in view first, as the key of its base row. */
export function wallKeys(ctx: RoomContext, prefer?: string | null, only = false): { key: string; frame: RunFrame }[] {
  const frames = ctx.frames.map(wallRunFrame);
  const walls = wallsByName(ctx.doc.walls).flatMap((w) => frames.find((f) => f.wallId === w.id) ?? []);
  return walls.filter((f) => !only || f.wallId === prefer).sort((a, b) => Number(b.wallId === prefer) - Number(a.wallId === prefer)).map((frame) => ({ key: `${frame.wallId}:base`, frame }));
}

/** Free stretches of the row this item belongs to, for its own height. `layout` is without fillers, `full` with them. */
export function freeFor(ctx: RoomContext, layout: LayoutDocument, runs: readonly KitchenRun[], wall: { key: string; frame: RunFrame }, item: KitchenItem, rules: FillerRules, full = layout): { free: Interval[]; units: KitchenRun["units"] } {
  const key = rowKey(wall.key, item);
  const level = itemLevel(item);
  const made = isDishwasher(item) ? null : makeItem(ctx, layout, item, "probe", wall.frame, rules);
  if (!made && !isDishwasher(item)) return { free: [], units: [] };
  const run = runs.find((r) => r.key === key) ?? { key, level, frame: wall.frame, units: [] };
  const span = made ? { bottomMm: made.elevationMm, topMm: made.elevationMm + made.config.height } : undefined;
  // A cabinet takes over the end panel of its row; a floating shelf has no side for it and hangs after it.
  const panels = made && isFloatingShelf(made.config) ? panelsOn(full, run).map(({ s, panel }): Interval => [s, s + panel.config.width]) : [];
  const taken = [...panels, ...blockedOn(ctx, layout, { ...run, span }), ...run.units.map((u): Interval => [u.s, unitEnd(u)])];
  const along: Interval[] = level === "second" ? carriedBy(layout, runs.find((r) => r.key === `${wall.frame.wallId}:upper`), made?.elevationMm ?? 0) : [[0, wall.frame.lengthMm]];
  return { free: along.flatMap(([from, to]) => freeSegments(from, to, taken)), units: run.units };
}

const samePlaces = (before: LayoutDocument, after: LayoutDocument) => {
  const now = new Map(after.cabinets.map((c) => [c.id, c]));
  return before.cabinets.every((c) => {
    const next = now.get(c.id);
    return next !== undefined && next.config.width === c.config.width && next.placement.xMm === c.placement.xMm && next.placement.yMm === c.placement.yMm;
  });
};

/** Puts the item into the first place that fits, without touching the other cabinets when that is possible. */
export function placeItem(ctx: RoomContext, layout: LayoutDocument, item: KitchenItem, { makeId, rules, prefer }: PlaceOptions): EditResult | null {
  const bare = withoutFillers(layout);
  const runs = kitchenRuns(ctx, bare);
  const width = itemWidth(item);
  if (isLCornerItem(item)) {
    for (const at of lCornerPlaces(bare, wallKeys(ctx, prefer))) {
      const result = editKitchen(ctx, layout, { type: "insert", runKey: at.key, s: at.s, item }, makeId, rules);
      if (result) return result;
    }
    return null;
  }
  const walls = wallKeys(ctx, prefer).flatMap((wall) => {
    const { free, units } = freeFor(ctx, bare, runs, wall, item, rules, layout);
    const fits = free.filter(([a, b]) => b - a >= width - TOUCH_MM);
    if (isCornerItem(item)) return [[0, 0], [wall.frame.lengthMm - width, wall.frame.lengthMm]].filter(([s]) => fits.some(([a, b]) => a <= s + 1 && b >= s + width - 1)).map(([, s]) => ({ key: wall.key, s }));
    return fits.flatMap(([a, b]) => {
      const ends = [a, Math.floor(b - width)];
      const beside = units.some((u) => Math.abs(u.s - b) <= TOUCH_MM) && !units.some((u) => Math.abs(unitEnd(u) - a) <= TOUCH_MM);
      return (beside ? ends.reverse() : ends).map((s) => ({ key: wall.key, s: Math.max(0, s) }));
    });
  });
  const islands = fitsIsland(item) ? runs.filter((r) => r.frame.wallId === null).map((r) => ({ key: r.key, s: Math.max(...r.units.map(unitEnd)) })) : [];
  let moved: EditResult | null = null;
  for (const at of prefer === "island" ? [...islands, ...walls] : [...walls, ...islands]) {
    const result = editKitchen(ctx, layout, { type: "insert", runKey: at.key, s: at.s, item }, makeId, rules);
    if (result && samePlaces(bare, result.layout)) return result;
    moved ??= result;
  }
  return moved;
}

/** Hoods of a wall. */
export const hoodsOn = (layout: LayoutDocument, frame: RunFrame): Interval[] =>
  objectsOf(layout).flatMap((o) => {
    const box = o.catalogId.startsWith("aspirator") && getCatalogObject(o.catalogId)?.mounting === "wall" ? objectBox(o) : null;
    const at = box && boxInterval(frame, box, 300, box.bottomMm, box.topMm);
    return at ? [at] : [];
  });

const SNAP_MM = 150;

/** Where an item let go at `atMm` (its middle) goes: beside the cabinet under it, to the near end of a free stretch, or right there. */
export function dropPlace(ctx: RoomContext, layout: LayoutDocument, wall: { key: string; frame: RunFrame }, item: KitchenItem, atMm: number, rules: FillerRules): number {
  const bare = withoutFillers(layout);
  const width = itemWidth(item);
  const { free, units } = freeFor(ctx, bare, kitchenRuns(ctx, bare), wall, item, rules, layout);
  if (isCornerItem(item)) return atMm;
  const over = units.find((u) => atMm >= u.s && atMm <= unitEnd(u));
  if (over) return atMm < over.s + over.widthMm / 2 ? over.s : unitEnd(over);
  if (wall.frame.wallId === null) return atMm < 0 ? 0 : Math.max(0, ...units.map(unitEnd));
  const s = Math.round((atMm - width / 2) / 10) * 10;
  const stretch = free.find(([a, b]) => atMm >= a && atMm <= b);
  if (!stretch) return Math.max(0, s);
  const [a, b] = [Math.ceil(stretch[0]), Math.floor(stretch[1]) - width];
  return b <= a || s - a < SNAP_MM ? a : b - s < SNAP_MM ? b : s;
}

const GRID_MM = 400;

/** An appliance or decor object in the first free place: at the island, along the walls, or on a grid in the room. */
export function placeObject(ctx: RoomContext, layout: LayoutDocument, catalogId: string, { makeId, prefer, nearMm, near }: Pick<PlaceOptions, "makeId" | "prefer" | "nearMm" | "near">): EditResult | null {
  const entry = getCatalogObject(catalogId);
  const start = entry && newRoomObject(catalogId, makeId(), nextObjectName(layout, entry), ctx.doc.ceilingHeightMm);
  if (!entry || !start) return null;
  if (isWorktopDecor(entry)) {
    const first = prefer ? worktopPlaces(ctx, layout, entry, near, prefer) : [];
    const next = atFirstPlace(ctx, layout, start, nearMm === undefined ? [...first, ...worktopPlaces(ctx, layout, entry)] : first);
    return next && { layout: next, selectId: null };
  }
  if (entry.atIsland && (nearMm === undefined || prefer === "island")) {
    const next = atFirstPlace(ctx, layout, start, islandPlaces(ctx, layout, entry, start.placement.elevationMm, near));
    if (next) return { layout: next, selectId: null };
  }
  const { width, depth } = objectSize(entry);
  const walls = wallKeys(ctx, prefer, nearMm !== undefined);
  const along = walls.flatMap(({ frame }) => Array.from({ length: Math.floor((frame.lengthMm - width) / 100) + 1 }, (_, i): { at: Point; rotationDeg: number } => ({ at: pointAt(frame, width / 2 + i * 100, depth / 2), rotationDeg: frame.rotationDeg })));
  const xs = ctx.doc.walls.map((w) => w.start.x);
  const ys = ctx.doc.walls.map((w) => w.start.y);
  const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const grid: { at: Point; rotationDeg: number }[] = [];
  for (let x = Math.min(...xs) + GRID_MM; x < Math.max(...xs); x += GRID_MM) for (let y = Math.min(...ys) + GRID_MM; y < Math.max(...ys); y += GRID_MM) grid.push({ at: { x, y }, rotationDeg: 0 });
  grid.push({ at: middle, rotationDeg: 0 });
  const away = (p: Point) => Math.hypot(p.x - middle.x, p.y - middle.y);
  const wanted = nearMm === undefined || !walls.length ? null : pointAt(walls[0].frame, nearMm, depth / 2);
  const from = (p: Point) => (wanted ? Math.hypot(p.x - wanted.x, p.y - wanted.y) : away(p));
  grid.sort((a, b) => from(a.at) - from(b.at));
  if (wanted) along.sort((a, b) => from(a.at) - from(b.at));
  const toWall = entry.mounting === "wall" || (entry.category === "appliance" && entry.mounting !== "ceiling");
  for (const { at, rotationDeg } of toWall ? along : grid) {
    const turned = { ...start, placement: { ...start.placement, rotationDeg } };
    const object = { ...turned, placement: snapObject(ctx, layout, turned, at, DEFAULT_SNAP).placement };
    const next = addObject(layout, object);
    if (validateItem(ctx, next, object.id).length === 0) return { layout: next, selectId: null };
  }
  return null;
}
