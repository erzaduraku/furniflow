import { orientation, pointInPolygon, polygonOf, wallLength } from "@/features/rooms/calculations/geometry";
import { footprintCorners, obstacleFootprint } from "@/features/rooms/calculations/obstacles";
import { findOverlappingOpenings } from "@/features/rooms/calculations/openings";
import { newId, wallsFromPoints, type IdFactory } from "@/features/rooms/calculations/walls";
import type { Point, RoomDocument, Wall } from "@/features/rooms/types";

/*
 * Room shapes the wizard offers. Muri A is on top, B on the left, C at the bottom, D on the right; the inner walls of L
 * and U rooms are E to H, clockwise. The letter is computed and never saved. The first wall is always A and the last
 * one B, so the two main walls keep their ids (and what stands on them) when the shape changes.
 */

export type RoomShape = "rectangle" | "l" | "u";
export type RoomDims = { a: number; b: number; c: number; d: number; e: number; f: number };
export type DimKey = keyof RoomDims;

export const SHAPE_DIMS: Record<RoomShape, readonly DimKey[]> = {
  rectangle: ["a", "b"],
  l: ["a", "b", "d", "c"],
  u: ["a", "b", "d", "c", "e", "f"],
};

const LETTERS: Record<RoomShape, readonly string[]> = {
  rectangle: ["A", "D", "C", "B"],
  l: ["A", "D", "E", "F", "C", "B"],
  u: ["A", "D", "E", "F", "G", "H", "C", "B"],
};

export const DEFAULT_ROOM = { shape: "rectangle" as RoomShape, a: 3200, b: 2450, heightMm: 2600, thicknessMm: 100 };

export const WALL_MIN_MM = 500;
export const WALL_MAX_MM = 20_000;
/** Shortest offset between the two parts of an L or U room. */
const STEP_MIN_MM = 100;

function shapePoints(shape: RoomShape, { a, b, c, d, e, f }: RoomDims): Point[] {
  const p = (x: number, y: number): Point => ({ x, y });
  if (shape === "l") return [p(0, 0), p(a, 0), p(a, c), p(d, c), p(d, b), p(0, b)];
  if (shape === "u") return [p(0, 0), p(a, 0), p(a, c), p(a - e, c), p(a - e, f), p(d, f), p(d, b), p(0, b)];
  return [p(0, 0), p(a, 0), p(a, b), p(0, b)];
}

/** Sensible starting measurements of a shape, from the outer size. */
export function defaultDims(shape: RoomShape, a: number, b: number): RoomDims {
  const half = (v: number) => Math.round(v / 100) * 50;
  if (shape === "u") return { a, b, c: b, d: Math.round(a / 150) * 50, e: Math.round(a / 150) * 50, f: half(b) };
  return { a, b, c: half(b), d: half(a), e: 0, f: 0 };
}

export type DimError = { key: DimKey; code: "range" | "shape" };

export function dimError(shape: RoomShape, dims: RoomDims): DimError | null {
  for (const key of SHAPE_DIMS[shape]) {
    const v = dims[key];
    if (!Number.isInteger(v) || v < WALL_MIN_MM || v > WALL_MAX_MM) return { key, code: "range" };
  }
  if (shape === "l") {
    if (dims.c > dims.b - STEP_MIN_MM) return { key: "c", code: "shape" };
    if (dims.d > dims.a - STEP_MIN_MM) return { key: "d", code: "shape" };
  }
  if (shape === "u") {
    if (dims.f > Math.min(dims.b, dims.c) - STEP_MIN_MM) return { key: "f", code: "shape" };
    if (dims.d + dims.e > dims.a - STEP_MIN_MM) return { key: "e", code: "shape" };
  }
  return null;
}

/** Shape and measurements of existing walls; null for rooms drawn freely in the professional editor. */
export function detectRoomShape(walls: Wall[]): { shape: RoomShape; dims: RoomDims } | null {
  const shape = (["rectangle", "l", "u"] as const).find((s) => LETTERS[s].length === walls.length);
  if (!shape) return null;
  const o = walls[0].start;
  const pts = walls.map((w) => ({ x: w.start.x - o.x, y: w.start.y - o.y }));
  const at = (i: number) => pts[i] ?? { x: 0, y: 0 };
  const a = at(1).x;
  const b = at(pts.length - 1).y;
  if (a <= 0 || b <= 0) return null;
  const dims: RoomDims =
    shape === "rectangle"
      ? defaultDims("rectangle", a, b)
      : shape === "l"
        ? { a, b, c: at(2).y, d: at(3).x, e: 0, f: 0 }
        : { a, b, c: at(2).y, d: at(5).x, e: a - at(3).x, f: at(4).y };
  const expected = shapePoints(shape, dims);
  return expected.every((p, i) => p.x === pts[i].x && p.y === pts[i].y) ? { shape, dims } : null;
}

export function shapeWalls(shape: RoomShape, dims: RoomDims, thicknessMm: number, makeId: IdFactory = newId): Wall[] {
  return wallsFromPoints(shapePoints(shape, dims), thicknessMm, makeId);
}

/**
 * The room with a new shape or new measurements. Walls that still exist keep their id, thickness and height; doors,
 * windows and fixed points that no longer fit are left out.
 */
export function reshapeRoom(doc: RoomDocument, shape: RoomShape, dims: RoomDims, makeId: IdFactory = newId): RoomDocument {
  const before = detectRoomShape(doc.walls);
  const fresh = shapeWalls(shape, dims, doc.walls[0]?.thicknessMm ?? DEFAULT_ROOM.thicknessMm, makeId);
  const last = fresh.length - 1;
  const keep = (i: number): Wall | undefined => {
    if (before?.shape === shape) return doc.walls[i];
    if (!before) return undefined;
    return i === 0 ? doc.walls[0] : i === last ? doc.walls[doc.walls.length - 1] : undefined;
  };
  const walls = fresh.map((w, i) => {
    const old = keep(i);
    return old ? { ...w, id: old.id, name: old.name, thicknessMm: old.thicknessMm, heightMm: old.heightMm } : w;
  });
  const lengths = new Map(walls.map((w) => [w.id, Math.round(wallLength(w))]));

  const openings = doc.openings.flatMap((o) => {
    const len = lengths.get(o.wallId);
    if (len === undefined || o.widthMm > len) return [];
    return [{ ...o, offsetMm: Math.min(o.offsetMm, len - o.widthMm) }];
  });
  const clashing = new Set(findOverlappingOpenings(openings).map(([, b]) => b.id));
  const orient = orientation(walls);
  const polygon = polygonOf(walls);
  const obstacles = doc.obstacles.flatMap((o) => {
    const len = o.wallId ? lengths.get(o.wallId) : undefined;
    if (o.wallId && (len === undefined || o.widthMm > len)) return [];
    const next = len === undefined ? o : { ...o, xMm: Math.min(o.xMm, len - o.widthMm) };
    return footprintCorners(obstacleFootprint(next, walls, orient)).every((c) => pointInPolygon(c, polygon, 1)) ? [next] : [];
  });
  return { ...doc, walls, openings: openings.filter((o) => !clashing.has(o.id)), obstacles };
}

/** Names the app used to save itself; published designs still have them, with the letters of an older order. */
const GENERATED_NAME = /^Muri [A-H]$/;

/** Such a name is never shown, so the user can't choose it. */
export const isGeneratedName = (name: string) => GENERATED_NAME.test(name);

/** The name a user typed for the wall, or null. */
export const typedWallName = (wall: Pick<Wall, "name">): string | null => (wall.name && !isGeneratedName(wall.name) ? wall.name : null);

/** "Muri A", or the name the user typed. */
export function wallName(walls: Wall[], id: string): string {
  const i = walls.findIndex((w) => w.id === id);
  if (i < 0) return "";
  const typed = typedWallName(walls[i]);
  if (typed) return typed;
  return `Muri ${wallLetters(walls)[i] ?? String.fromCharCode(65 + i)}`;
}

/** Four walls are lettered by where they stand, so a room that is not an exact rectangle keeps A on top and D right. */
function wallLetters(walls: Wall[]): readonly string[] {
  if (walls.length !== 4) return Object.values(LETTERS).find((l) => l.length === walls.length) ?? [];
  const middleY = walls.map((w) => w.start.y + w.end.y);
  const top = middleY.indexOf(Math.min(...middleY));
  const corners = polygonOf(walls);
  const clockwise = corners.reduce((s, p, i) => s + p.x * corners[(i + 1) % 4].y - corners[(i + 1) % 4].x * p.y, 0) > 0;
  const order = clockwise ? LETTERS.rectangle : ["A", "B", "C", "D"];
  return walls.map((_, i) => order[(i - top + 4) % 4]);
}

/** "A" for "Muri A", for use inside sentences. */
export const wallLetter = (walls: Wall[], id: string) => wallName(walls, id).replace(/^Muri\s+/, "");

/** The walls in the order people read them: A, B, C, D, … */
export const wallsByName = (walls: Wall[]): Wall[] => [...walls].sort((a, b) => wallName(walls, a.id).localeCompare(wallName(walls, b.id)));

/** Floor area in m² (shoelace), for display. */
export function floorAreaM2(walls: Wall[]): number {
  const p = polygonOf(walls);
  const sum = p.reduce((s, q, i) => s + q.x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * q.y, 0);
  return Math.abs(sum) / 2_000_000;
}
