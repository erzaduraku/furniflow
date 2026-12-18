import { add, cross, dot, normalizeDegrees, projectOnWall, scale, sub, wallLength } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

import type { RoomContext, WallFrame } from "./collision";
import { boxCorners, cabinetBox, cabinetExtents, categoryOf, countertopBox, frame, localToPlan, originForCenter, roundPlacement } from "./placement";
import type { LayoutDocument, PlacedCabinet, Placement, PlanBox } from "./types";

/*
 * Snapping works in the frame of the cabinet's (target) rotation: `a` runs along the width (u), `b` from back to
 * front (v). Near a wall the cabinet turns to face the room with its back on the wall's inner face (wall thickness is
 * outside the inner face, so nothing reaches into it), then its sides snap to wall ends (corners) and to neighbours.
 */

export type SnapSettings = {
  enabled: boolean;
  /** Distance within which walls, corners and neighbours attract. */
  thresholdMm: number;
  /** Gap kept between side-by-side cabinets. */
  spacingMm: number;
  /** Free positions (no wall or neighbour in reach) are rounded to this grid. */
  gridMm: number;
};

export const DEFAULT_SNAP: SnapSettings = { enabled: true, thresholdMm: 150, spacingMm: 0, gridMm: 10 };

export type Guide = { kind: "wall" | "corner" | "edge" | "back" | "height"; from: Point; to: Point; heightMm: number };

export type SnapResult = { placement: Placement; guides: Guide[]; wallId: string | null };

const sameRotation = (a: number, b: number) => {
  const d = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return Math.min(d, 360 - d) < 0.5;
};

const overlapLength = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

/** Wall the cabinet's back is closest to, if within reach. */
function nearestWall(ctx: RoomContext, center: Point, width: number, depth: number, threshold: number): WallFrame | null {
  let best: { f: WallFrame; score: number } | null = null;
  for (const f of ctx.frames) {
    const { along, inward } = projectOnWall(f.wall, center, ctx.orient);
    const back = inward - depth / 2;
    if (back > threshold || back < -depth) continue;
    if (along < -width / 2 || along > wallLength(f.wall) + width / 2) continue;
    const score = Math.abs(back);
    if (!best || score < best.score) best = { f, score };
  }
  return best?.f ?? null;
}

type Candidate = { value: number; delta: number; guide: Guide; neighbour: PlacedCabinet | null };

/**
 * Where a cabinet dragged so that its footprint centre is at `desiredCenter` ends up. Pure; the caller decides whether
 * the result is a valid placement (see `validateLayout`).
 */
export function snapCabinet(ctx: RoomContext, layout: LayoutDocument, cabinet: PlacedCabinet, desiredCenter: Point, settings: SnapSettings): SnapResult {
  const { width, depth, height } = cabinetExtents(cabinet.config);
  const footprint = { id: cabinet.id, width, depth, height, elevationMm: cabinet.placement.elevationMm, rotationDeg: cabinet.placement.rotationDeg, alignWallTops: categoryOf(cabinet.config) === "wall" };
  const r = snapFootprint(ctx, layout, footprint, desiredCenter, settings);
  return { placement: roundPlacement({ xMm: r.origin.x, yMm: r.origin.y, elevationMm: r.elevationMm, rotationDeg: r.rotationDeg }), guides: r.guides, wallId: r.wallId };
}

/** A box to snap: its plan size, height band and current rotation. */
export type Footprint = {
  id: string;
  width: number;
  depth: number;
  height: number;
  elevationMm: number;
  rotationDeg: number;
  /** Wall cabinets align their top edge with wall-cabinet neighbours. */
  alignWallTops: boolean;
};

/** Snapped rear-left corner of the footprint (before rounding), with its rotation and elevation. */
export type FootprintSnap = { origin: Point; rotationDeg: number; elevationMm: number; guides: Guide[]; wallId: string | null };

/** Snapping of any footprint against walls, corners and the cabinets of the layout (cabinets and fixed objects share it). */
export function snapFootprint(ctx: RoomContext, layout: LayoutDocument, f: Footprint, desiredCenter: Point, settings: SnapSettings): FootprintSnap {
  const { width: W, depth: D, height: H } = f;
  let elevation = f.elevationMm;

  if (!settings.enabled) {
    return { origin: originForCenter(desiredCenter, W, D, f.rotationDeg), rotationDeg: f.rotationDeg, elevationMm: elevation, guides: [], wallId: null };
  }

  const t = settings.thresholdMm;
  const wall = nearestWall(ctx, desiredCenter, W, D, t);
  const rotation = wall ? wall.rotationDeg : f.rotationDeg;
  const { u, v } = frame(rotation);
  let A = dot(desiredCenter, u) - W / 2;
  let B = dot(desiredCenter, v) - D / 2;
  const at = (a: number, b: number) => add(scale(u, a), scale(v, b));
  const guides: Guide[] = [];
  let range: [number, number] | null = null;
  let snappedA = false;

  if (wall) {
    B = dot(wall.wall.start, v);
    const s = dot(wall.wall.start, u);
    const e = dot(wall.wall.end, u);
    range = [Math.min(s, e), Math.max(s, e)];
    if (range[1] - range[0] >= W) {
      A = Math.min(Math.max(A, range[0]), range[1] - W);
      if (A - range[0] < t) {
        A = range[0];
        snappedA = true;
        guides.push({ kind: "corner", from: at(A, B), to: at(A, B + D), heightMm: elevation });
      } else if (range[1] - (A + W) < t) {
        A = range[1] - W;
        snappedA = true;
        guides.push({ kind: "corner", from: at(A + W, B), to: at(A + W, B + D), heightMm: elevation });
      }
    }
  }

  // Neighbours with the same orientation: side by side (same height band) or stacked (aligned edges).
  const candidates: Candidate[] = [];
  let backCandidate: { value: number; delta: number } | null = null;
  for (const other of layout.cabinets) {
    if (other.id === f.id || !sameRotation(other.placement.rotationDeg, rotation)) continue;
    const ob = cabinetBox(other);
    const oa = dot(ob.origin, u);
    const obb = dot(ob.origin, v);
    const bOverlap = overlapLength(B, B + D, obb, obb + ob.depthMm) > 1;
    const zOverlap = overlapLength(elevation, elevation + H, ob.bottomMm, ob.topMm) > 1;
    const edge = (a: number): Guide => ({ kind: "edge", from: at(a, Math.min(B, obb)), to: at(a, Math.max(B + D, obb + ob.depthMm)), heightMm: Math.min(elevation, ob.bottomMm) });
    const push = (value: number, guideAt: number) => candidates.push({ value, delta: Math.abs(value - A), guide: edge(guideAt), neighbour: other });
    if (bOverlap && zOverlap) {
      push(oa + ob.widthMm + settings.spacingMm, oa + ob.widthMm);
      push(oa - settings.spacingMm - W, oa);
    } else if (bOverlap) {
      push(oa, oa);
      push(oa + ob.widthMm - W, oa + ob.widthMm);
    }
    if (!wall && Math.abs(obb - B) < t && (!backCandidate || Math.abs(obb - B) < backCandidate.delta)) backCandidate = { value: obb, delta: Math.abs(obb - B) };
  }

  const fits = (a: number) => !range || (a >= range[0] - 0.5 && a + W <= range[1] + 0.5);
  const best = candidates.filter((c) => c.delta < t && fits(c.value)).sort((x, y) => x.delta - y.delta)[0];
  if (best && (!snappedA || best.delta < 1)) {
    A = best.value;
    snappedA = true;
    guides.push(best.guide);
    // Wall cabinets next to wall cabinets: align the top edges.
    const n = best.neighbour;
    if (n && f.alignWallTops && categoryOf(n.config) === "wall") {
      const top = cabinetBox(n).topMm;
      if (top - H !== elevation) {
        elevation = top - H;
        guides.push({ kind: "height", from: at(A, B), to: at(A + W, B), heightMm: top });
      }
    }
  }
  if (backCandidate) {
    B = backCandidate.value;
    guides.push({ kind: "back", from: at(A, B), to: at(A + W, B), heightMm: elevation });
  }

  if (wall) guides.unshift({ kind: "wall", from: at(A, B), to: at(A + W, B), heightMm: elevation });
  let origin = at(A, B);
  if (!wall && !snappedA && !backCandidate && settings.gridMm > 0) {
    origin = { x: Math.round(origin.x / settings.gridMm) * settings.gridMm, y: Math.round(origin.y / settings.gridMm) * settings.gridMm };
  }
  return { origin, rotationDeg: rotation, elevationMm: Math.max(0, elevation), guides, wallId: wall?.wall.id ?? null };
}

// ---------------------------------------------------------------------------- distances

export type Clearance = { side: "left" | "right" | "front"; from: Point; to: Point; mm: number; heightMm: number };

const MAX_CLEARANCE_MM = 20_000;

function rayHit(p: Point, dir: Point, a: Point, b: Point): number | null {
  const s = sub(b, a);
  const denom = cross(dir, s);
  if (Math.abs(denom) < 1e-9) return null;
  const q = sub(a, p);
  const t = cross(q, s) / denom;
  const w = cross(q, dir) / denom;
  return t >= -0.5 && w >= -1e-9 && w <= 1 + 1e-9 ? Math.max(t, 0) : null;
}

/** Free distance from the cabinet's sides and front to the nearest wall or furniture at the same height. */
export function measureClearances(ctx: RoomContext, layout: LayoutDocument, id: string): Clearance[] {
  const cabinet = layout.cabinets.find((c) => c.id === id);
  if (!cabinet) return [];
  const box = cabinetBox(cabinet);
  const segments: [Point, Point][] = ctx.polygon.map((p, i) => [p, ctx.polygon[(i + 1) % ctx.polygon.length]]);
  const others: PlanBox[] = [...layout.cabinets.filter((c) => c.id !== id).map(cabinetBox), ...layout.countertops.map(countertopBox)];
  for (const o of others) {
    if (overlapLength(box.bottomMm, box.topMm, o.bottomMm, o.topMm) <= 1) continue;
    const c = boxCorners(o);
    for (let i = 0; i < 4; i++) segments.push([c[i], c[(i + 1) % 4]]);
  }
  const { u, v } = frame(box.rotationDeg);
  const p = cabinet.placement;
  const height = box.bottomMm + Math.min(box.topMm - box.bottomMm, 900) / 2;
  const rays: [Clearance["side"], Point, Point][] = [
    ["left", localToPlan(p, 0, box.depthMm / 2), scale(u, -1)],
    ["right", localToPlan(p, box.widthMm, box.depthMm / 2), u],
    ["front", localToPlan(p, box.widthMm / 2, box.depthMm), v],
  ];
  const out: Clearance[] = [];
  for (const [side, from, dir] of rays) {
    let best = MAX_CLEARANCE_MM;
    for (const [a, b] of segments) {
      const hit = rayHit(from, dir, a, b);
      if (hit !== null && hit < best) best = hit;
    }
    if (best < MAX_CLEARANCE_MM) out.push({ side, from, to: add(from, scale(dir, best)), mm: Math.round(best), heightMm: height });
  }
  return out;
}
