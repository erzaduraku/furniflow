import { add, dot, scale, sub } from "../calculations/geometry";
import type { Point } from "../types";
import { planToWorld, type Vec3 } from "./units";

/** Non-indexed triangle list in world units (3 floats per vertex), with flat normals. */
export type MeshData = { positions: number[]; normals: number[] };

export const emptyMesh = (): MeshData => ({ positions: [], normals: [] });

const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Adds a triangle wound counter-clockwise when seen from the side `normal` points to. */
export function pushTriangle(mesh: MeshData, a: Vec3, b: Vec3, c: Vec3, normal: Vec3) {
  const facing = dot3(cross3(sub3(b, a), sub3(c, a)), normal);
  if (Math.abs(facing) < 1e-12) return; // degenerate
  const [p, q, r] = facing > 0 ? [a, b, c] : [a, c, b];
  mesh.positions.push(...p, ...q, ...r);
  for (let i = 0; i < 3; i++) mesh.normals.push(...normal);
}

/** Convex polygon (fan) with one normal. */
export function pushConvexPolygon(mesh: MeshData, points: Vec3[], normal: Vec3) {
  for (let i = 1; i < points.length - 1; i++) pushTriangle(mesh, points[0], points[i], points[i + 1], normal);
}

/** Bounding box of a mesh in world units, or null when empty. */
export function meshBounds(mesh: MeshData): { min: Vec3; max: Vec3 } | null {
  if (mesh.positions.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], mesh.positions[i + k]);
      max[k] = Math.max(max[k], mesh.positions[i + k]);
    }
  }
  return { min, max };
}

// ---------------------------------------------------------------------------- vertical prisms

/** Keeps the part of a convex polygon where `dot(p - origin, axis)` lies in [lo, hi] (Sutherland–Hodgman). */
export function clipConvex(polygon: Point[], origin: Point, axis: Point, lo: number, hi: number): Point[] {
  const u = (p: Point) => dot(sub(p, origin), axis);
  const clip = (points: Point[], keep: (v: number) => boolean, limit: number) => {
    const out: Point[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const ua = u(a);
      const ub = u(b);
      if (keep(ua)) out.push(a);
      if (keep(ua) !== keep(ub)) out.push(add(a, scale(sub(b, a), (limit - ua) / (ub - ua))));
    }
    return out;
  };
  let result = polygon;
  if (Number.isFinite(lo)) result = clip(result, (v) => v >= lo - 1e-9, lo);
  if (Number.isFinite(hi)) result = clip(result, (v) => v <= hi + 1e-9, hi);
  return result;
}

/** [lo, hi] ranges of `range` that none of `covered` overlaps. */
export function subtractRanges(range: [number, number], covered: [number, number][]): [number, number][] {
  let parts: [number, number][] = [range];
  for (const [c0, c1] of covered) {
    parts = parts.flatMap(([a, b]): [number, number][] => {
      if (c1 <= a || c0 >= b) return [[a, b]];
      const out: [number, number][] = [];
      if (c0 > a) out.push([a, c0]);
      if (c1 < b) out.push([c1, b]);
      return out;
    });
  }
  return parts.filter(([a, b]) => b - a > 1e-9);
}

/**
 * Adds a vertical prism: convex plan `polygon` (mm) from `bottomMm` to `topMm`. `sideRanges(i)` returns the
 * height ranges of side face i (edge i → i+1) to draw; faces hidden by neighbouring pieces are left out.
 */
export function pushPrism(
  mesh: MeshData,
  polygon: Point[],
  bottomMm: number,
  topMm: number,
  sideRanges: (edge: number) => [number, number][],
  options: { bottom?: boolean } = {},
) {
  if (polygon.length < 3 || topMm <= bottomMm) return;
  const centroid = scale(polygon.reduce((s, p) => add(s, p), { x: 0, y: 0 }), 1 / polygon.length);
  pushConvexPolygon(mesh, polygon.map((p) => planToWorld(p, topMm)), [0, 1, 0]);
  if (options.bottom !== false) pushConvexPolygon(mesh, polygon.map((p) => planToWorld(p, bottomMm)), [0, -1, 0]);
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const edge = sub(b, a);
    const len = Math.hypot(edge.x, edge.y);
    if (len < 1e-6) continue;
    let n = { x: edge.y / len, y: -edge.x / len };
    if (dot(n, sub(a, centroid)) < 0) n = scale(n, -1);
    const normal: Vec3 = [n.x, 0, n.y];
    for (const [y0, y1] of sideRanges(i)) {
      pushConvexPolygon(mesh, [planToWorld(a, y0), planToWorld(b, y0), planToWorld(b, y1), planToWorld(a, y1)], normal);
    }
  }
}
