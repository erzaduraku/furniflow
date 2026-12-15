import type { Bounds } from "./coordinates";
import type { Point, Wall } from "../types";

export const EPSILON = 1e-6;

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
export const length = (a: Point) => Math.hypot(a.x, a.y);
export const distance = (a: Point, b: Point) => length(sub(a, b));
export const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const roundPoint = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

export function normalize(a: Point): Point {
  const len = length(a);
  return len < EPSILON ? { x: 0, y: 0 } : { x: a.x / len, y: a.y / len };
}

export const wallLength = (wall: Pick<Wall, "start" | "end">) => distance(wall.start, wall.end);
export const wallDirection = (wall: Pick<Wall, "start" | "end">) => normalize(sub(wall.end, wall.start));

/** Clockwise angle of the wall from the +x axis, in degrees [0, 360). */
export function wallAngleDeg(wall: Pick<Wall, "start" | "end">): number {
  const d = sub(wall.end, wall.start);
  return normalizeDegrees((Math.atan2(d.y, d.x) * 180) / Math.PI);
}

export function normalizeDegrees(deg: number): number {
  const r = deg % 360;
  const value = r < 0 ? r + 360 : r;
  return Math.abs(value - 360) < 1e-9 ? 0 : value;
}

/** Shoelace area; positive when the loop runs clockwise on screen (y down). */
export function signedArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export const polygonOf = (walls: Wall[]): Point[] => walls.map((w) => w.start);

/** +1 when walls run clockwise on screen, -1 otherwise (0 for degenerate loops). */
export function orientation(walls: Wall[]): 1 | -1 | 0 {
  const area = signedArea(polygonOf(walls));
  return area > EPSILON ? 1 : area < -EPSILON ? -1 : 0;
}

/** Unit normal pointing from the wall's inner face into the room. */
export function inwardNormal(wall: Pick<Wall, "start" | "end">, orient: number): Point {
  const d = wallDirection(wall);
  return orient >= 0 ? { x: -d.y, y: d.x } : { x: d.y, y: -d.x };
}

export function pointAlongWall(wall: Pick<Wall, "start" | "end">, offsetMm: number): Point {
  return add(wall.start, scale(wallDirection(wall), offsetMm));
}

/** Position of `point` relative to a wall: `along` from the start, `inward` distance into the room. */
export function projectOnWall(wall: Pick<Wall, "start" | "end">, point: Point, orient: number) {
  const rel = sub(point, wall.start);
  return { along: dot(rel, wallDirection(wall)), inward: dot(rel, inwardNormal(wall, orient)) };
}

export function distanceToSegment(point: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  if (len2 < EPSILON) return distance(point, a);
  const t = Math.max(0, Math.min(1, dot(sub(point, a), ab) / len2));
  return distance(point, add(a, scale(ab, t)));
}

/** Ray casting; points on an edge (within `tolerance`) count as inside. */
export function pointInPolygon(point: Point, polygon: Point[], tolerance = 0.5): boolean {
  for (let i = 0; i < polygon.length; i++) {
    if (distanceToSegment(point, polygon[i], polygon[(i + 1) % polygon.length]) <= tolerance) return true;
  }
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** True when segments ab and cd intersect (touching end points count). */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const o = (p: Point, q: Point, r: Point) => Math.sign(cross(sub(q, p), sub(r, p)));
  const onSeg = (p: Point, q: Point, r: Point) =>
    Math.min(p.x, r.x) <= q.x && q.x <= Math.max(p.x, r.x) && Math.min(p.y, r.y) <= q.y && q.y <= Math.max(p.y, r.y);
  const o1 = o(a, b, c);
  const o2 = o(a, b, d);
  const o3 = o(c, d, a);
  const o4 = o(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (
    (o1 === 0 && onSeg(a, c, b)) || (o2 === 0 && onSeg(a, d, b)) || (o3 === 0 && onSeg(c, a, d)) || (o4 === 0 && onSeg(c, b, d))
  );
}

/** Intersection of the infinite lines p + t·r and q + u·s, or null when parallel. */
export function lineIntersection(p: Point, r: Point, q: Point, s: Point): Point | null {
  const denom = cross(r, s);
  if (Math.abs(denom) < EPSILON) return null;
  const t = cross(sub(q, p), s) / denom;
  return add(p, scale(r, t));
}

/** Outer face corner where wall `i` starts (mitre between wall i-1 and wall i). */
function outerCorner(walls: Wall[], i: number, orient: number): Point {
  const prev = walls[(i - 1 + walls.length) % walls.length];
  const wall = walls[i];
  const prevOut = scale(inwardNormal(prev, orient), -prev.thicknessMm);
  const wallOut = scale(inwardNormal(wall, orient), -wall.thicknessMm);
  const hit = lineIntersection(add(prev.start, prevOut), sub(prev.end, prev.start), add(wall.start, wallOut), sub(wall.end, wall.start));
  // Parallel (straight continuation) or a very sharp spike: fall back to a plain offset.
  if (!hit || distance(hit, wall.start) > 4 * Math.max(prev.thicknessMm, wall.thicknessMm)) return add(wall.start, wallOut);
  return hit;
}

/** Wall body polygon [inner start, inner end, outer end, outer start] with mitred corners. */
export function wallOutline(walls: Wall[], index: number, orient: number): Point[] {
  const wall = walls[index];
  if (walls.length < 3 || orient === 0) {
    const out = scale(inwardNormal(wall, 1), -wall.thicknessMm);
    return [wall.start, wall.end, add(wall.end, out), add(wall.start, out)];
  }
  return [wall.start, wall.end, outerCorner(walls, (index + 1) % walls.length, orient), outerCorner(walls, index, orient)];
}

export function boundsOf(points: Point[]): Bounds | null {
  if (points.length === 0) return null;
  return points.reduce<Bounds>(
    (b, p) => ({ minX: Math.min(b.minX, p.x), minY: Math.min(b.minY, p.y), maxX: Math.max(b.maxX, p.x), maxY: Math.max(b.maxY, p.y) }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}

/** Bounds including wall thickness. */
export function roomBounds(walls: Wall[]): Bounds | null {
  const orient = orientation(walls);
  return boundsOf(walls.flatMap((_, i) => wallOutline(walls, i, orient)));
}

/** Points of a rotated rectangle centred at `center`. */
export function rectangleCorners(center: Point, width: number, depth: number, rotationDeg: number): Point[] {
  const rad = (rotationDeg * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) };
  const v = { x: -u.y, y: u.x };
  const hw = width / 2;
  const hd = depth / 2;
  return [
    add(center, add(scale(u, -hw), scale(v, -hd))),
    add(center, add(scale(u, hw), scale(v, -hd))),
    add(center, add(scale(u, hw), scale(v, hd))),
    add(center, add(scale(u, -hw), scale(v, hd))),
  ];
}
