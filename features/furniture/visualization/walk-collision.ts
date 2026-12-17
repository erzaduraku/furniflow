import { dot, pointInPolygon, sub } from "@/features/rooms/calculations/geometry";
import { footprintCorners } from "@/features/rooms/calculations/obstacles";
import { openingParts } from "@/features/rooms/three/opening-parts";
import type { OpeningModel, RoomModel } from "@/features/rooms/three/room-model";
import { worldToMm } from "@/features/rooms/three/units";
import { outwardOf } from "@/features/rooms/three/wall-geometry";
import type { Point } from "@/features/rooms/types";

import { objectBox, objectsOf } from "../layout/objects";
import { boxCorners, cabinetBox, countertopBox } from "../layout/placement";
import { getCatalogObject } from "../objects/catalog";
import type { LayoutDocument } from "../layout/types";

/*
 * Collision world for the first-person walkthrough, in plan millimetres. Built from the same room model and layout the
 * scene renders (never from the visual meshes): wall slices (solid where the wall reaches into the body column, so door
 * holes are open and window sills block), door frames and open leaves, obstacles, cabinets and countertops. The walker
 * is a vertical circle (radius) and every collider is a convex polygon.
 */

export type Collider = { id: string; polygon: Point[] };

export type WalkWorld = {
  colliders: Collider[];
  /** Inner room polygon: the walker must stay inside it or inside a doorway zone. */
  room: Point[];
  /** Passable openings, from inside the room to a short landing beyond the outer wall face. */
  doorways: Point[][];
};

export type BodySettings = { radiusMm: number; eyeHeightMm: number };

export const DEFAULT_BODY: BodySettings = { radiusMm: 250, eyeHeightMm: 1650 };
/** Objects lower than this are stepped over (skirting, rugs). */
export const STEP_HEIGHT_MM = 60;
/** The head reaches this far above the eyes. */
export const HEAD_ABOVE_EYES_MM = 120;
/** How far beyond the outer wall face the walker may step through a doorway. */
export const DOORWAY_LANDING_MM = 900;

/** Vertical extent of the walker's body. */
export const bodyColumn = (body: BodySettings): [number, number] => [STEP_HEIGHT_MM, body.eyeHeightMm + HEAD_ABOVE_EYES_MM];

const blocks = (bottomMm: number, topMm: number, [low, high]: [number, number]) => bottomMm < high && topMm > low;

/** Opening parts (frames, leaves) in plan: local x runs along the wall, local z through it. */
function openingPartColliders(o: OpeningModel, column: [number, number]): Collider[] {
  const c = Math.cos(o.rotationY);
  const s = Math.sin(o.rotationY);
  const center: Point = { x: worldToMm(o.center[0]), y: worldToMm(o.center[2]) };
  const centerHeight = worldToMm(o.center[1]);
  const out: Collider[] = [];
  for (const part of openingParts(o)) {
    if (part.material === "glass") continue;
    const [px, py, pz] = part.position.map(worldToMm);
    const [sx, sy, sz] = part.size.map(worldToMm);
    if (!blocks(centerHeight + py - sy / 2, centerHeight + py + sy / 2, column)) continue;
    // Rotation about world Y by θ: x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ (plan y = world z).
    const toPlan = (lx: number, lz: number): Point => ({ x: center.x + lx * c + lz * s, y: center.y - lx * s + lz * c });
    out.push({
      id: `opening:${o.id}:${part.key}`,
      polygon: [toPlan(px - sx / 2, pz - sz / 2), toPlan(px + sx / 2, pz - sz / 2), toPlan(px + sx / 2, pz + sz / 2), toPlan(px - sx / 2, pz + sz / 2)],
    });
  }
  return out;
}

/** Doorway zone of a passable opening: its width, from the inner face through the wall plus a landing outside. */
function doorwayZone(model: RoomModel, o: OpeningModel): Point[] | null {
  const wall = model.walls.find((w) => w.id === o.wallId);
  if (!wall) return null;
  const dir = { x: (wall.end.x - wall.start.x) / wall.lengthMm, y: (wall.end.y - wall.start.y) / wall.lengthMm };
  const out = outwardOf(wall);
  const a = { x: wall.start.x + dir.x * o.offsetMm, y: wall.start.y + dir.y * o.offsetMm };
  const b = { x: a.x + dir.x * o.widthMm, y: a.y + dir.y * o.widthMm };
  const depth = wall.thicknessMm + DOORWAY_LANDING_MM;
  // Starts slightly inside the room so the zone overlaps the room polygon (no gap at the inner face).
  const inner = -50;
  return [
    { x: a.x + out.x * inner, y: a.y + out.y * inner },
    { x: b.x + out.x * inner, y: b.y + out.y * inner },
    { x: b.x + out.x * depth, y: b.y + out.y * depth },
    { x: a.x + out.x * depth, y: a.y + out.y * depth },
  ];
}

/** An opening is walkable when the wall above it starts above the head and its sill is low enough to step over. */
export function isPassable(o: Pick<OpeningModel, "type" | "sillHeightMm" | "heightMm">, body: BodySettings): boolean {
  if (o.type === "window") return false;
  const [low, high] = bodyColumn(body);
  return o.sillHeightMm <= low && o.sillHeightMm + o.heightMm >= high;
}

export function buildWalkWorld(model: RoomModel, layout: LayoutDocument | null, body: BodySettings = DEFAULT_BODY): WalkWorld {
  const column = bodyColumn(body);
  const colliders: Collider[] = [];

  for (const wall of model.walls) {
    for (const [i, slice] of wall.slices.entries()) {
      if (slice.ranges.some(([bottom, top]) => blocks(bottom, top, column))) colliders.push({ id: `wall:${wall.id}:${i}`, polygon: slice.polygon });
    }
  }
  for (const o of model.openings) colliders.push(...openingPartColliders(o, column));
  for (const o of model.obstacles) {
    if (blocks(o.zMm, o.zMm + o.heightMm, column)) colliders.push({ id: `obstacle:${o.id}`, polygon: footprintCorners(o.footprint) });
  }
  for (const c of layout?.cabinets ?? []) {
    const box = cabinetBox(c);
    if (blocks(box.bottomMm, box.topMm, column)) colliders.push({ id: `cabinet:${c.id}`, polygon: boxCorners(box) });
  }
  for (const t of layout?.countertops ?? []) {
    const box = countertopBox(t);
    if (blocks(box.bottomMm, box.topMm, column)) colliders.push({ id: `countertop:${t.id}`, polygon: boxCorners(box) });
  }
  for (const o of layout ? objectsOf(layout) : []) {
    const box = objectBox(o);
    if (box && getCatalogObject(o.catalogId)?.blocksWalking && blocks(box.bottomMm, box.topMm, column)) colliders.push({ id: `object:${o.id}`, polygon: boxCorners(box) });
  }

  const doorways = model.openings
    .filter((o) => isPassable(o, body))
    .map((o) => doorwayZone(model, o))
    .filter((z): z is Point[] => z !== null);

  return { colliders, room: model.polygon, doorways };
}

// ---------------------------------------------------------------------------- geometry

function closestOnSegment(p: Point, a: Point, b: Point): Point {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  const t = len2 > 0 ? Math.min(1, Math.max(0, dot(sub(p, a), ab) / len2)) : 0;
  return { x: a.x + ab.x * t, y: a.y + ab.y * t };
}

/** Strictly inside a polygon (any orientation). */
function inside(p: Point, polygon: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Displacement that moves a circle out of a polygon, or null when they do not touch. */
export function penetration(center: Point, radius: number, polygon: Point[]): Point | null {
  let best: Point | null = null;
  let bestD = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const q = closestOnSegment(center, polygon[i], polygon[(i + 1) % polygon.length]);
    const d = Math.hypot(center.x - q.x, center.y - q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  if (!best) return null;
  const isInside = inside(center, polygon);
  if (!isInside && bestD >= radius) return null;
  if (bestD < 1e-9) {
    // Exactly on the boundary: push away from the polygon's centre.
    const c = polygon.reduce((acc, p) => ({ x: acc.x + p.x / polygon.length, y: acc.y + p.y / polygon.length }), { x: 0, y: 0 });
    const away = { x: center.x - c.x, y: center.y - c.y };
    const len = Math.hypot(away.x, away.y) || 1;
    return { x: (away.x / len) * radius, y: (away.y / len) * radius };
  }
  const n = { x: (center.x - best.x) / bestD, y: (center.y - best.y) / bestD };
  // Inside: move to the nearest edge and beyond by the radius; outside: just out of contact.
  const push = isInside ? -(bestD + radius) : radius - bestD;
  return { x: n.x * push, y: n.y * push };
}

export function isAllowed(world: WalkWorld, p: Point): boolean {
  return pointInPolygon(p, world.room, 0) || world.doorways.some((z) => inside(p, z));
}

export function collides(world: WalkWorld, p: Point, radius: number): boolean {
  return world.colliders.some((c) => penetration(p, radius - 0.5, c.polygon) !== null);
}

const SOLVER_ITERATIONS = 4;

/** Pushes a circle out of every collider (a few passes so corners settle without jitter). */
function resolve(world: WalkWorld, p: Point, radius: number): Point {
  let q = p;
  for (let pass = 0; pass < SOLVER_ITERATIONS; pass++) {
    let moved = false;
    for (const c of world.colliders) {
      const d = penetration(q, radius, c.polygon);
      if (d && Math.hypot(d.x, d.y) > 1e-6) {
        q = { x: q.x + d.x, y: q.y + d.y };
        moved = true;
      }
    }
    if (!moved) break;
  }
  return q;
}

/**
 * Moves the walker by `delta` with sliding: the move is split into steps no longer than half the radius (no tunnelling
 * through thin walls), each step is resolved against the colliders, and a step that would leave the room (other than
 * through a doorway) or still overlaps something is retried along each axis, then dropped.
 */
export function moveWalker(world: WalkWorld, from: Point, delta: Point, radius: number): Point {
  const dist = Math.hypot(delta.x, delta.y);
  if (dist < 1e-6) return from;
  const steps = Math.max(1, Math.ceil(dist / (radius / 2)));
  const step = { x: delta.x / steps, y: delta.y / steps };
  let p = from;
  const ok = (q: Point) => isAllowed(world, q) && !collides(world, q, radius);
  for (let i = 0; i < steps; i++) {
    const candidates = [step, { x: step.x, y: 0 }, { x: 0, y: step.y }];
    let next: Point | null = null;
    for (const d of candidates) {
      if (d.x === 0 && d.y === 0) continue;
      const q = resolve(world, { x: p.x + d.x, y: p.y + d.y }, radius);
      if (ok(q)) {
        next = q;
        break;
      }
    }
    if (!next) break;
    p = next;
  }
  return p;
}

/** A free standing point: the room centre if free, else the nearest free grid point inside the room. */
export function findSpawn(world: WalkWorld, radius: number, gridMm = 200): Point | null {
  const poly = world.room;
  if (poly.length < 3) return null;
  const minX = Math.min(...poly.map((p) => p.x));
  const maxX = Math.max(...poly.map((p) => p.x));
  const minY = Math.min(...poly.map((p) => p.y));
  const maxY = Math.max(...poly.map((p) => p.y));
  const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const free = (p: Point) => pointInPolygon(p, poly, 0) && !collides(world, p, radius + 50);
  if (free(centre)) return centre;
  const candidates: Point[] = [];
  for (let x = minX + radius; x <= maxX - radius; x += gridMm) {
    for (let y = minY + radius; y <= maxY - radius; y += gridMm) candidates.push({ x, y });
  }
  candidates.sort((a, b) => Math.hypot(a.x - centre.x, a.y - centre.y) - Math.hypot(b.x - centre.x, b.y - centre.y));
  return candidates.find(free) ?? null;
}
