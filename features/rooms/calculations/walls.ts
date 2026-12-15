import { add, roundPoint, samePoint, scale, wallDirection, wallLength } from "./geometry";
import type { Point, Wall } from "../types";

// Walls form a closed loop: wall[i].end === wall[i + 1].start. Corner i is the start of wall i.
// Every function here keeps that invariant and returns new arrays (no mutation).

export const DEFAULT_WALL_THICKNESS_MM = 100;
export const MIN_WALL_LENGTH_MM = 50;

export const nextIndex = (i: number, n: number) => (i + 1) % n;
export const prevIndex = (i: number, n: number) => (i - 1 + n) % n;

export type IdFactory = () => string;
export const newId: IdFactory = () => crypto.randomUUID();

/** Closed loop of walls through `points` (in order). */
export function wallsFromPoints(points: Point[], thicknessMm: number, makeId: IdFactory = newId): Wall[] {
  return points.map((start, i) => ({
    id: makeId(),
    name: null,
    start: roundPoint(start),
    end: roundPoint(points[nextIndex(i, points.length)]),
    thicknessMm,
    heightMm: null,
  }));
}

/** Rectangle with its first corner at the origin, running clockwise on screen. */
export function rectangleWalls(widthMm: number, lengthMm: number, thicknessMm: number, makeId: IdFactory = newId): Wall[] {
  return wallsFromPoints(
    [
      { x: 0, y: 0 },
      { x: widthMm, y: 0 },
      { x: widthMm, y: lengthMm },
      { x: 0, y: lengthMm },
    ],
    thicknessMm,
    makeId,
  );
}

/** Width/length when the walls are an axis-aligned rectangle, otherwise null. */
export function rectangleSize(walls: Wall[]): { widthMm: number; lengthMm: number; origin: Point } | null {
  if (walls.length !== 4 || !isClosed(walls)) return null;
  if (!walls.every((w) => w.start.x === w.end.x || w.start.y === w.end.y)) return null;
  const horizontal = walls.map((w) => w.start.y === w.end.y);
  if (horizontal[0] === horizontal[1] || horizontal[0] !== horizontal[2] || horizontal[1] !== horizontal[3]) return null;
  const xs = walls.map((w) => w.start.x);
  const ys = walls.map((w) => w.start.y);
  const origin = { x: Math.min(...xs), y: Math.min(...ys) };
  return { widthMm: Math.max(...xs) - origin.x, lengthMm: Math.max(...ys) - origin.y, origin };
}

/** Resizes a rectangular room keeping its top-left corner; wall ids and order are kept. */
export function resizeRectangle(walls: Wall[], widthMm: number, lengthMm: number): Wall[] {
  const size = rectangleSize(walls);
  if (!size) return walls;
  const { origin } = size;
  const map = (p: Point): Point => ({
    x: p.x === origin.x ? origin.x : origin.x + widthMm,
    y: p.y === origin.y ? origin.y : origin.y + lengthMm,
  });
  return walls.map((w) => ({ ...w, start: map(w.start), end: map(w.end) }));
}

export function isClosed(walls: Wall[]): boolean {
  return walls.length >= 3 && walls.every((w, i) => samePoint(w.end, walls[nextIndex(i, walls.length)].start));
}

/** Indices i where wall i does not end where wall i+1 starts. */
export function connectionGaps(walls: Wall[]): number[] {
  if (walls.length < 2) return [];
  return walls.flatMap((w, i) => (samePoint(w.end, walls[nextIndex(i, walls.length)].start) ? [] : [i]));
}

/** Moves corner `index` (start of wall index, end of the previous wall); both connected walls follow. */
export function moveCorner(walls: Wall[], index: number, point: Point): Wall[] {
  const p = roundPoint(point);
  const prev = prevIndex(index, walls.length);
  return walls.map((w, i) => {
    if (i === index && i === prev) return { ...w, start: p, end: p };
    if (i === index) return { ...w, start: p };
    if (i === prev) return { ...w, end: p };
    return w;
  });
}

/** Sets a wall's length by moving its end corner along the wall direction (the next wall follows). */
export function setWallLength(walls: Wall[], index: number, lengthMm: number): Wall[] {
  const wall = walls[index];
  const end = add(wall.start, scale(wallDirection(wall), lengthMm));
  return moveCorner(walls, nextIndex(index, walls.length), end);
}

/** Moves both corners of a wall; neighbours stay connected. */
export function setWallPoints(walls: Wall[], index: number, start: Point, end: Point): Wall[] {
  return moveCorner(moveCorner(walls, index, start), nextIndex(index, walls.length), end);
}

/** Translates one wall (both corners) by `delta`. */
export function translateWall(walls: Wall[], index: number, delta: Point): Wall[] {
  const wall = walls[index];
  return setWallPoints(walls, index, add(wall.start, delta), add(wall.end, delta));
}

/** Splits wall `index` at `offsetMm` from its start. The first part keeps the id; the second gets `newWallId`. */
export function splitWall(walls: Wall[], index: number, offsetMm: number, newWallId: string): Wall[] {
  const wall = walls[index];
  const point = roundPoint(add(wall.start, scale(wallDirection(wall), offsetMm)));
  const first: Wall = { ...wall, end: point };
  const second: Wall = { ...wall, id: newWallId, name: null, start: point };
  return [...walls.slice(0, index), first, second, ...walls.slice(index + 1)];
}

/** Removes wall `index`; the previous wall is extended to the removed wall's end corner. Needs 4+ walls. */
export function removeWall(walls: Wall[], index: number): Wall[] {
  if (walls.length <= 3) return walls;
  const removed = walls[index];
  const prev = prevIndex(index, walls.length);
  return walls.flatMap((w, i) => (i === index ? [] : i === prev ? [{ ...w, end: removed.end }] : [w]));
}

export const perimeterMm = (walls: Wall[]) => walls.reduce((sum, w) => sum + wallLength(w), 0);

export const wallLabel = (walls: Wall[], id: string) => {
  const index = walls.findIndex((w) => w.id === id);
  const wall = walls[index];
  return wall?.name ?? `Wall ${index + 1}`;
};
