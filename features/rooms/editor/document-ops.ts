import { add, orientation, wallLength } from "../calculations/geometry";
import { attachToWall, detachFromWall, moveObstacleTo, obstacleFootprint, OBSTACLE_SPECS } from "../calculations/obstacles";
import { findFreeOffset, openingEnd } from "../calculations/openings";
import {
  type IdFactory,
  moveCorner,
  newId,
  removeWall,
  resizeRectangle,
  setWallLength,
  setWallPoints,
  splitWall,
  wallsFromPoints,
} from "../calculations/walls";
import type { Obstacle, ObstacleType, Opening, OpeningType, Point, RoomDocument, SelectionItem, Wall } from "../types";

// Pure document operations used by the editor store. Each returns a new document (or the same object
// when nothing changes, so the store can skip a history entry).

type RoomPatch = Partial<Pick<RoomDocument, "name" | "roomType" | "ceilingHeightMm">>;

export function updateRoom(doc: RoomDocument, patch: RoomPatch): RoomDocument {
  const changed = (Object.keys(patch) as (keyof RoomPatch)[]).some((k) => patch[k] !== undefined && patch[k] !== doc[k]);
  return changed ? { ...doc, ...patch } : doc;
}

export function resizeRectangleRoom(doc: RoomDocument, widthMm: number, lengthMm: number): RoomDocument {
  const walls = resizeRectangle(doc.walls, widthMm, lengthMm);
  return walls === doc.walls ? doc : { ...doc, walls };
}

export function setAllWallThickness(doc: RoomDocument, thicknessMm: number): RoomDocument {
  if (doc.walls.every((w) => w.thicknessMm === thicknessMm)) return doc;
  return { ...doc, walls: doc.walls.map((w) => ({ ...w, thicknessMm })) };
}

// ---------------------------------------------------------------------------- walls

const wallIndex = (doc: RoomDocument, id: string) => doc.walls.findIndex((w) => w.id === id);

export function moveRoomCorner(doc: RoomDocument, wallId: string, point: Point): RoomDocument {
  const i = wallIndex(doc, wallId);
  if (i < 0) return doc;
  const p = { x: Math.round(point.x), y: Math.round(point.y) };
  if (doc.walls[i].start.x === p.x && doc.walls[i].start.y === p.y) return doc;
  return { ...doc, walls: moveCorner(doc.walls, i, p) };
}

export type WallPatch = {
  name?: string | null;
  thicknessMm?: number;
  heightMm?: number | null;
  lengthMm?: number;
  start?: Point;
  end?: Point;
};

export function updateWall(doc: RoomDocument, wallId: string, patch: WallPatch): RoomDocument {
  const i = wallIndex(doc, wallId);
  if (i < 0) return doc;
  let walls = doc.walls;
  const wall = walls[i];
  if (patch.start || patch.end) {
    walls = setWallPoints(walls, i, patch.start ?? wall.start, patch.end ?? wall.end);
  }
  if (patch.lengthMm !== undefined && patch.lengthMm !== Math.round(wallLength(walls[i]))) {
    walls = setWallLength(walls, i, patch.lengthMm);
  }
  const props: Partial<Wall> = {};
  if (patch.name !== undefined && patch.name !== wall.name) props.name = patch.name;
  if (patch.thicknessMm !== undefined && patch.thicknessMm !== wall.thicknessMm) props.thicknessMm = patch.thicknessMm;
  if (patch.heightMm !== undefined && patch.heightMm !== wall.heightMm) props.heightMm = patch.heightMm;
  if (Object.keys(props).length > 0) walls = walls.map((w, j) => (j === i ? { ...w, ...props } : w));
  if (walls === doc.walls || walls.every((w, j) => sameWall(w, doc.walls[j]))) return doc;
  return { ...doc, walls };
}

const sameWall = (a: Wall, b: Wall) =>
  a.start.x === b.start.x && a.start.y === b.start.y && a.end.x === b.end.x && a.end.y === b.end.y &&
  a.name === b.name && a.thicknessMm === b.thicknessMm && a.heightMm === b.heightMm;

/** Splits a wall in two at `offsetMm`. Openings and wall objects move to the part they sit on. */
export function splitRoomWall(doc: RoomDocument, wallId: string, offsetMm: number, makeId: IdFactory = newId): RoomDocument {
  const i = wallIndex(doc, wallId);
  if (i < 0) return doc;
  const offset = Math.round(offsetMm);
  if (offset <= 0 || offset >= Math.round(wallLength(doc.walls[i]))) return doc;
  const secondId = makeId();
  const walls = splitWall(doc.walls, i, offset, secondId);
  const openings = doc.openings.map((o) => {
    if (o.wallId !== wallId) return o;
    const center = o.offsetMm + o.widthMm / 2;
    return center > offset ? { ...o, wallId: secondId, offsetMm: o.offsetMm - offset } : o;
  });
  const obstacles = doc.obstacles.map((ob) => {
    if (ob.wallId !== wallId) return ob;
    const center = ob.xMm + ob.widthMm / 2;
    return center > offset ? { ...ob, wallId: secondId, xMm: ob.xMm - offset } : ob;
  });
  return { ...doc, walls, openings, obstacles };
}

/** Removes a wall (min. 3 remain). Its openings are removed; its wall objects stay where they are on the floor. */
export function deleteWall(doc: RoomDocument, wallId: string): RoomDocument {
  const i = wallIndex(doc, wallId);
  if (i < 0 || doc.walls.length <= 3) return doc;
  const orient = orientation(doc.walls);
  const obstacles = doc.obstacles.map((ob) => (ob.wallId === wallId ? detachFromWall(ob, doc.walls, orient) : ob));
  return {
    ...doc,
    walls: removeWall(doc.walls, i),
    openings: doc.openings.filter((o) => o.wallId !== wallId),
    obstacles,
  };
}

/** Replaces the outline with a new closed polygon. Openings are removed; wall objects become floor objects. */
export function replaceOutline(doc: RoomDocument, points: Point[], thicknessMm: number, makeId: IdFactory = newId): RoomDocument {
  const orient = orientation(doc.walls);
  const obstacles = doc.obstacles.map((ob) => (ob.wallId ? detachFromWall(ob, doc.walls, orient) : ob));
  return { ...doc, walls: wallsFromPoints(points, thicknessMm, makeId), openings: [], obstacles };
}

// ---------------------------------------------------------------------------- openings

export const OPENING_DEFAULTS: Record<"door" | "window", Omit<Opening, "id" | "wallId" | "offsetMm">> = {
  door: { type: "door", widthMm: 900, heightMm: 2100, sillHeightMm: 0, swing: "left", opensInward: true },
  window: { type: "window", widthMm: 1200, heightMm: 1200, sillHeightMm: 900, swing: null, opensInward: true },
};

export function newOpening(type: OpeningType, wallId: string, offsetMm: number, id: string = newId()): Opening {
  const defaults = OPENING_DEFAULTS[type === "window" ? "window" : "door"];
  return { ...defaults, type, id, wallId, offsetMm, swing: type === "door" ? defaults.swing : type === "window" ? null : "none" };
}

export function addOpening(doc: RoomDocument, opening: Opening): RoomDocument {
  return { ...doc, openings: [...doc.openings, opening] };
}

export function updateOpening(doc: RoomDocument, id: string, patch: Partial<Omit<Opening, "id">>): RoomDocument {
  const current = doc.openings.find((o) => o.id === id);
  if (!current) return doc;
  const next = { ...current, ...patch };
  if ((Object.keys(next) as (keyof Opening)[]).every((k) => next[k] === current[k])) return doc;
  return { ...doc, openings: doc.openings.map((o) => (o.id === id ? next : o)) };
}

// ---------------------------------------------------------------------------- obstacles

export function newObstacle(type: ObstacleType, at: Point, id: string = newId()): Obstacle {
  const spec = OBSTACLE_SPECS[type];
  return {
    id,
    type,
    label: null,
    wallId: null,
    xMm: Math.round(at.x),
    yMm: Math.round(at.y),
    zMm: spec.zMm,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
    heightMm: spec.heightMm,
    rotationDeg: 0,
  };
}

export function addObstacle(doc: RoomDocument, obstacle: Obstacle): RoomDocument {
  return { ...doc, obstacles: [...doc.obstacles, obstacle] };
}

export function updateObstacle(doc: RoomDocument, id: string, patch: Partial<Omit<Obstacle, "id">>): RoomDocument {
  const current = doc.obstacles.find((o) => o.id === id);
  if (!current) return doc;
  const next = { ...current, ...patch };
  if ((Object.keys(next) as (keyof Obstacle)[]).every((k) => next[k] === current[k])) return doc;
  return { ...doc, obstacles: doc.obstacles.map((o) => (o.id === id ? next : o)) };
}

/** Attaches (`wallId`) or detaches (`null`) an obstacle, converting its coordinates. */
export function setObstacleWall(doc: RoomDocument, id: string, wallId: string | null): RoomDocument {
  const current = doc.obstacles.find((o) => o.id === id);
  if (!current || current.wallId === wallId) return doc;
  const orient = orientation(doc.walls);
  const wall = wallId ? doc.walls.find((w) => w.id === wallId) : undefined;
  if (wallId && !wall) return doc;
  const floor = detachFromWall(current, doc.walls, orient);
  const next = wall ? attachToWall(floor, wall, doc.walls, orient) : floor;
  return { ...doc, obstacles: doc.obstacles.map((o) => (o.id === id ? next : o)) };
}

/** Moves an obstacle so its centre is at `point` (wall objects slide along their wall). */
export function moveObstacle(doc: RoomDocument, id: string, point: Point): RoomDocument {
  const current = doc.obstacles.find((o) => o.id === id);
  if (!current) return doc;
  const next = moveObstacleTo(current, point, doc.walls, orientation(doc.walls));
  return updateObstacle(doc, id, next);
}

/** Moves several obstacles by `delta` relative to their positions in `base` (used while dragging). */
export function moveObstaclesBy(base: RoomDocument, ids: string[], delta: Point): RoomDocument {
  const orient = orientation(base.walls);
  let next = base;
  for (const id of ids) {
    const ob = base.obstacles.find((o) => o.id === id);
    if (!ob) continue;
    const center = ob.wallId
      ? obstacleFootprint(ob, base.walls, orient).center
      : { x: ob.xMm, y: ob.yMm };
    next = moveObstacle(next, id, add(center, delta));
  }
  return next;
}

/** Moves an opening along its wall so its centre is at `centerMm` (clamped onto the wall). */
export function slideOpening(doc: RoomDocument, id: string, centerMm: number): RoomDocument {
  const current = doc.openings.find((o) => o.id === id);
  const wall = current && doc.walls.find((w) => w.id === current.wallId);
  if (!current || !wall) return doc;
  const len = Math.floor(wallLength(wall));
  const offsetMm = Math.max(0, Math.min(len - current.widthMm, Math.round(centerMm - current.widthMm / 2)));
  return updateOpening(doc, id, { offsetMm });
}

// ---------------------------------------------------------------------------- selection-wide

export function deleteItems(doc: RoomDocument, items: SelectionItem[]): RoomDocument {
  const ids = (kind: SelectionItem["kind"]) => new Set(items.filter((s) => s.kind === kind).map((s) => s.id));
  const openingIds = ids("opening");
  const obstacleIds = ids("obstacle");
  let next: RoomDocument = {
    ...doc,
    openings: doc.openings.filter((o) => !openingIds.has(o.id)),
    obstacles: doc.obstacles.filter((o) => !obstacleIds.has(o.id)),
  };
  for (const id of ids("wall")) next = deleteWall(next, id);
  const unchanged = next.openings.length === doc.openings.length && next.obstacles.length === doc.obstacles.length && next.walls === doc.walls;
  return unchanged ? doc : next;
}

const DUPLICATE_SHIFT_MM = 200;

/** Copies openings (next free spot on the same wall) and obstacles (shifted). Returns the new selection. */
export function duplicateItems(
  doc: RoomDocument,
  items: SelectionItem[],
  makeId: IdFactory = newId,
): { doc: RoomDocument; selection: SelectionItem[]; skipped: number } {
  let next = doc;
  const selection: SelectionItem[] = [];
  let skipped = 0;
  for (const item of items) {
    if (item.kind === "opening") {
      const o = next.openings.find((x) => x.id === item.id);
      const wall = o && next.walls.find((w) => w.id === o.wallId);
      if (!o || !wall) continue;
      const offset = findFreeOffset(wall, next.openings, o.widthMm, openingEnd(o) + 100);
      if (offset === null) {
        skipped++;
        continue;
      }
      const copy = { ...o, id: makeId(), offsetMm: offset };
      next = addOpening(next, copy);
      selection.push({ kind: "opening", id: copy.id });
    } else if (item.kind === "obstacle") {
      const ob = next.obstacles.find((x) => x.id === item.id);
      if (!ob) continue;
      const copy: Obstacle = ob.wallId
        ? { ...ob, id: makeId(), xMm: ob.xMm + ob.widthMm + 100 }
        : { ...ob, id: makeId(), ...shift({ x: ob.xMm, y: ob.yMm }) };
      next = addObstacle(next, copy);
      selection.push({ kind: "obstacle", id: copy.id });
    } else {
      skipped++;
    }
  }
  return { doc: next, selection, skipped };
}

function shift(p: Point) {
  const q = add(p, { x: DUPLICATE_SHIFT_MM, y: DUPLICATE_SHIFT_MM });
  return { xMm: q.x, yMm: q.y };
}

/** Selection items that still exist in `doc`. */
export function pruneSelection(doc: RoomDocument, items: SelectionItem[]): SelectionItem[] {
  return items.filter((s) => {
    if (s.kind === "wall" || s.kind === "corner") return doc.walls.some((w) => w.id === s.id);
    if (s.kind === "opening") return doc.openings.some((o) => o.id === s.id);
    return doc.obstacles.some((o) => o.id === s.id);
  });
}
