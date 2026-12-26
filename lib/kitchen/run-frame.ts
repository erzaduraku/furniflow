import type { RoomContext, WallFrame } from "@/features/furniture/layout/collision";
import { boxCorners, frame, roundPlacement } from "@/features/furniture/layout/placement";
import type { Placement, PlanBox } from "@/features/furniture/layout/types";
import { add, dot, normalizeDegrees, scale, sub, wallLength } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

/**
 * A straight line cabinets stand along: `s` runs left → right seen from the front (from `origin` along `u`), `n` points
 * from the back to the front. Walls and the island use the same frame.
 */
export type RunFrame = { wallId: string | null; origin: Point; u: Point; n: Point; rotationDeg: number; lengthMm: number };

export type Interval = [from: number, to: number];

export function wallRunFrame(f: WallFrame): RunFrame {
  return {
    wallId: f.wall.id,
    origin: f.forward ? f.wall.start : f.wall.end,
    u: f.u,
    n: f.n,
    rotationDeg: Math.round(f.rotationDeg * 1000) / 1000,
    lengthMm: Math.round(wallLength(f.wall)),
  };
}

export function freeFrame(origin: Point, rotationDeg: number, lengthMm: number): RunFrame {
  const { u, v } = frame(rotationDeg);
  return { wallId: null, origin, u, n: v, rotationDeg: normalizeDegrees(rotationDeg), lengthMm };
}

export const pointAt = (f: RunFrame, s: number, inward = 0): Point => add(f.origin, add(scale(f.u, s), scale(f.n, inward)));

export function placementAt(f: RunFrame, s: number, elevationMm = 0, inward = 0): Placement {
  const p = pointAt(f, s, inward);
  return roundPlacement({ xMm: p.x, yMm: p.y, elevationMm, rotationDeg: f.rotationDeg });
}

export const alongOf = (f: RunFrame, p: Point) => dot(sub(p, f.origin), f.u);
export const inwardOf = (f: RunFrame, p: Point) => dot(sub(p, f.origin), f.n);

export function sameDirection(a: number, b: number): boolean {
  const d = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return Math.min(d, 360 - d) < 0.5;
}

/** Part of the run a plan box covers within `depthMm` of the back line, or null when it stays clear of it. */
export function boxInterval(f: RunFrame, box: PlanBox, depthMm: number, bottomMm: number, topMm: number): Interval | null {
  if (Math.min(topMm, box.topMm) - Math.max(bottomMm, box.bottomMm) <= 1) return null;
  const corners = boxCorners(box);
  const inward = corners.map((c) => inwardOf(f, c));
  if (Math.max(...inward) <= 1 || Math.min(...inward) >= depthMm - 1) return null;
  const along = corners.map((c) => alongOf(f, c));
  const from = Math.max(0, Math.min(...along));
  const to = Math.min(f.lengthMm, Math.max(...along));
  // Turned walls give 1871.9999 for 1872: that must not cost a millimetre.
  return to - from > 1 ? [Math.floor(from + 0.01), Math.ceil(to - 0.01)] : null;
}

/** Doors, windows and fixed obstacles in the way of furniture of this depth and height. */
export function blockedIntervals(ctx: RoomContext, f: RunFrame, depthMm: number, bottomMm: number, topMm: number): Interval[] {
  return ctx.keepClear.flatMap((k) => {
    const i = boxInterval(f, k.box, depthMm, bottomMm, topMm);
    return i ? [i] : [];
  });
}

/** What is left of [from, to] after taking the blocked parts out. */
export function freeSegments(from: number, to: number, blocked: readonly Interval[]): Interval[] {
  const out: Interval[] = [];
  let cursor = from;
  for (const [a, b] of [...blocked].sort((x, y) => x[0] - y[0])) {
    if (b <= cursor) continue;
    if (a >= to) break;
    if (a > cursor) out.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (to > cursor) out.push([cursor, to]);
  return out;
}

export const intervalsOverlap = (a: Interval, b: Interval) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1;
