/*
 * The five stops of the walk, computed from the room (pure). Plan coordinates are the room's: integer-ish mm,
 * x right / y down; heights are mm above the floor.
 */

import { generateCached, boxCorners, cabinetBox, countertopBox, localToPlan } from "@/features/furniture/layout/placement";
import { objectBox } from "@/features/furniture/layout/objects";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { pointInPolygon } from "@/features/rooms/calculations/geometry";
import type { Point, RoomDocument } from "@/features/rooms/types";

import { STOP_KEYS, type StopKey } from "./types";

export const EYE_HEIGHT_MM = 1600;
export const WALL_MARGIN_MM = 300;
const FURNITURE_MARGIN_MM = 150;
/** Boxes reaching above this block the camera's path; lower ones can be looked over. */
const PATH_BLOCK_MM = 1450;
const GRID_MM = 100;
/** The film fills the phone: a tall screen cuts its sides, so the kitchen has to fit the narrower picture. */
export const FILM_ASPECT = 9 / 19.5;
/** The overview stands at least this far from every cabinet where the room allows it. */
const OVERVIEW_GAP_MM = 1200;

export type Pose = { eye: Point; eyeHeightMm: number; look: Point; lookHeightMm: number; /** Vertical, degrees. */ fov: number };
export type Stop = Pose & { key: StopKey };

export type SceneBox = {
  corners: Point[];
  center: Point;
  /** Unit vector out of the front face. */
  front: Point;
  widthMm: number;
  bottomMm: number;
  topMm: number;
  drawers: boolean;
};

export type StopScene = {
  polygon: Point[];
  /** Door centres with the unit normal pointing into the room. */
  doors: { point: Point; inward: Point }[];
  cabinets: SceneBox[];
  countertops: SceneBox[];
  tables: SceneBox[];
};

const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
const len = (a: Point) => Math.hypot(a.x, a.y);
const dist = (a: Point, b: Point) => len(sub(a, b));
const unit = (a: Point): Point => (len(a) > 1e-6 ? mul(a, 1 / len(a)) : { x: 0, y: 1 });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const mean = (points: Point[]): Point => mul(points.reduce(add, { x: 0, y: 0 }), 1 / Math.max(points.length, 1));
const lerp = (a: Point, b: Point, t: number): Point => add(a, mul(sub(b, a), t));

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(dot(ab, ab), 1e-6)));
  return dist(p, lerp(a, b, t));
}

const wallDistance = (p: Point, polygon: Point[]) => Math.min(...polygon.map((a, i) => distanceToSegment(p, a, polygon[(i + 1) % polygon.length])));

/** Inside a convex quad (a furniture footprint), grown by `margin`. */
const inBox = (p: Point, box: SceneBox, margin: number) =>
  pointInPolygon(p, box.corners) || box.corners.some((a, i) => distanceToSegment(p, a, box.corners[(i + 1) % box.corners.length]) < margin);

export function isFree(p: Point, scene: StopScene, wallMargin = WALL_MARGIN_MM): boolean {
  if (!pointInPolygon(p, scene.polygon) || wallDistance(p, scene.polygon) < wallMargin - 0.5) return false;
  return ![...scene.cabinets, ...scene.tables].some((b) => inBox(p, b, FURNITURE_MARGIN_MM));
}

function gridPoints(scene: StopScene): Point[] {
  const xs = scene.polygon.map((p) => p.x);
  const ys = scene.polygon.map((p) => p.y);
  const out: Point[] = [];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += GRID_MM)
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += GRID_MM) out.push({ x, y });
  return out;
}

/** All places the camera may stand; the wall margin shrinks in rooms too small for 30 cm. */
export function freePoints(scene: StopScene): Point[] {
  for (const margin of [WALL_MARGIN_MM, 150, 0]) {
    const points = gridPoints(scene).filter((p) => isFree(p, scene, margin));
    if (points.length > 0) return points;
  }
  return [mean(scene.polygon)];
}

const nearest = (p: Point, points: Point[]) => points.reduce((best, q) => (dist(p, q) < dist(p, best) ? q : best), points[0]);

/** `p` when the camera may stand there, else the closest place where it may. */
const place = (p: Point, scene: StopScene, free: Point[]) => (isFree(p, scene) ? p : nearest(p, free));

/** True when a straight camera move stays inside the walls and outside everything taller than the eye line. */
export function clearPath(a: Point, b: Point, scene: StopScene): boolean {
  const tall = [...scene.cabinets, ...scene.tables].filter((box) => box.topMm > PATH_BLOCK_MM);
  const steps = Math.max(1, Math.ceil(dist(a, b) / 50));
  for (let i = 1; i < steps; i++) {
    const p = lerp(a, b, i / steps);
    if (!pointInPolygon(p, scene.polygon) || wallDistance(p, scene.polygon) < 100) return false;
    if (tall.some((box) => pointInPolygon(p, box.corners))) return false;
  }
  return true;
}

/** Waypoints between two stops (empty when the straight line is clear), e.g. around the inner corner of an L room. */
export function routeBetween(a: Point, b: Point, scene: StopScene, free: Point[] = freePoints(scene)): Point[] {
  if (clearPath(a, b, scene)) return [];
  const byLength = [...free].sort((p, q) => dist(a, p) + dist(p, b) - (dist(a, q) + dist(q, b)));
  const via = byLength.find((p) => clearPath(a, p, scene) && clearPath(p, b, scene));
  if (via) return [via];
  const fromA = byLength.filter((p) => clearPath(a, p, scene));
  for (const p of fromA) {
    const q = byLength.find((c) => clearPath(p, c, scene) && clearPath(c, b, scene));
    if (q) return [p, q];
  }
  return [];
}

/** Vertical field of view (degrees) that keeps every corner of every box inside a portrait frame. */
export function fovToFit(eye: Point, eyeHeightMm: number, look: Point, lookHeightMm: number, boxes: SceneBox[], aspect = FILM_ASPECT): number {
  const f = [look.x - eye.x, lookHeightMm - eyeHeightMm, look.y - eye.y];
  const fl = Math.hypot(...f) || 1;
  const forward = f.map((v) => v / fl);
  const rl = Math.hypot(forward[0], forward[2]) || 1;
  const right = [-forward[2] / rl, 0, forward[0] / rl];
  const up = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  let tan = 0;
  for (const box of boxes)
    for (const c of box.corners)
      for (const h of [box.bottomMm, box.topMm]) {
        const d = [c.x - eye.x, h - eyeHeightMm, c.y - eye.y];
        const along = d[0] * forward[0] + d[1] * forward[1] + d[2] * forward[2];
        if (along <= 1) return 180;
        const x = Math.abs(d[0] * right[0] + d[2] * right[2]) / along;
        const y = Math.abs(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / along;
        tan = Math.max(tan, y, x / aspect);
      }
  return (2 * Math.atan(tan * 1.08) * 180) / Math.PI;
}

/** The point to aim at so the outermost corners are equally far to the left and right (the narrowest lens). */
export function aimAt(eye: Point, target: Point, boxes: SceneBox[]): Point {
  const base = Math.atan2(target.y - eye.y, target.x - eye.x);
  const angles = boxes.flatMap((b) => b.corners.map((c) => Math.atan2(Math.sin(Math.atan2(c.y - eye.y, c.x - eye.x) - base), Math.cos(Math.atan2(c.y - eye.y, c.x - eye.x) - base))));
  if (angles.length === 0) return target;
  const turn = base + (Math.min(...angles) + Math.max(...angles)) / 2;
  const reach = dist(eye, target);
  return { x: eye.x + Math.cos(turn) * reach, y: eye.y + Math.sin(turn) * reach };
}

const clampFov = (fov: number, min: number, max: number) => Math.min(max, Math.max(min, fov));

export function computeStops(scene: StopScene): Stop[] {
  const free = freePoints(scene);
  const roomCenter = mean(scene.polygon);
  const furniture = scene.cabinets.length > 0 ? scene.cabinets : scene.countertops;
  const cabinetsCenter = furniture.length > 0 ? mean(furniture.map((c) => c.center)) : roomCenter;
  const pose = (key: StopKey, eye: Point, look: Point, lookHeightMm: number, fov: number): Stop => ({ key, eye, eyeHeightMm: EYE_HEIGHT_MM, look, lookHeightMm, fov });

  // 1. At the door; without one, in the middle of the longest wall that has no cabinet against it.
  const emptyWall = scene.polygon
    .map((a, i) => ({ a, b: scene.polygon[(i + 1) % scene.polygon.length] }))
    .sort((x, y) => dist(y.a, y.b) - dist(x.a, x.b))
    .find(({ a, b }) => !scene.cabinets.some((c) => distanceToSegment(c.center, a, b) < 500));
  const entry = scene.doors[0];
  const doorEye = entry ? add(entry.point, mul(entry.inward, 400)) : emptyWall ? lerp(lerp(emptyWall.a, emptyWall.b, 0.5), roomCenter, 0.2) : roomCenter;
  const door = pose("door", place(doorEye, scene, free), cabinetsCenter, 1000, 70);

  // 2. Behind the table, looking over it at the kitchen; without one, from the middle of the room.
  const table = scene.tables[0];
  const away = table ? unit(sub(table.center, cabinetsCenter)) : { x: 0, y: 0 };
  const tableEye = table ? add(table.center, mul(away, 900 + table.widthMm / 4)) : roomCenter;
  const tableLook = table ? lerp(table.center, cabinetsCenter, 0.4) : cabinetsCenter;
  const atTable = pose("table", place(tableEye, scene, free), tableLook, 850, 68);

  // 3. Close to the worktop and the handles, preferring a drawer unit under the longest countertop.
  const top = [...scene.countertops].sort((a, b) => b.widthMm - a.widthMm)[0] ?? [...scene.cabinets].filter((c) => c.bottomMm < 500 && c.topMm < 1200).sort((a, b) => b.widthMm - a.widthMm)[0];
  const under = top ? scene.cabinets.find((c) => c.drawers && c.topMm <= top.topMm + 50 && distanceToSegment(c.center, top.corners[0], top.corners[1]) < 900) : undefined;
  const front = under?.front ?? top?.front ?? { x: 0, y: 1 };
  const face = under ? add(under.center, mul(under.front, dist(under.corners[0], under.corners[3]) / 2)) : top ? lerp(top.corners[2], top.corners[3], 0.5) : cabinetsCenter;
  const counter = pose("counter", place(add(face, mul(front, 750)), scene, free), face, 800, 55);

  // 4. Where two runs meet; a straight kitchen is seen along the run at 45 degrees.
  let cornerPair: { a: SceneBox; b: SceneBox } | null = null;
  const base = scene.cabinets.filter((c) => c.bottomMm < 500);
  let gap = 900;
  for (const a of base)
    for (const b of base) {
      if (a === b || Math.abs(dot(a.front, b.front)) > 0.3) continue;
      const d = Math.min(...a.corners.flatMap((p) => b.corners.map((q) => dist(p, q))));
      if (d < gap) {
        gap = d;
        cornerPair = { a, b };
      }
    }
  let cornerEye: Point;
  let cornerLook: Point;
  if (cornerPair) {
    const { a, b } = cornerPair;
    const [p, q] = a.corners.flatMap((p) => b.corners.map((q) => [p, q] as const)).sort((x, y) => dist(...x) - dist(...y))[0];
    cornerLook = lerp(p, q, 0.5);
    cornerEye = add(cornerLook, mul(unit(add(a.front, b.front)), 1800));
  } else {
    const run = scene.cabinets[0];
    const along = run ? unit(sub(run.corners[1], run.corners[0])) : { x: 1, y: 0 };
    const end = [...scene.cabinets].sort((x, y) => dot(y.center, along) - dot(x.center, along))[0];
    cornerLook = cabinetsCenter;
    cornerEye = end ? add(end.center, add(mul(end.front, 1500), mul(along, 900))) : roomCenter;
  }
  const corner = pose("corner", place(cornerEye, scene, free), cornerLook, 1000, 65);

  // 5. The whole kitchen: in front of every cabinet, where the narrowest lens fits them all.
  const boxes = [...scene.cabinets, ...scene.countertops];
  const heights = boxes.flatMap((b) => [b.bottomMm, b.topMm]);
  const midHeight = heights.length > 0 ? (Math.min(...heights) + Math.max(...heights)) / 2 : 1000;
  const xs = boxes.flatMap((b) => b.corners.map((c) => c.x));
  const ys = boxes.flatMap((b) => b.corners.map((c) => c.y));
  const bboxCenter = boxes.length > 0 ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 } : roomCenter;
  let wide = { eye: nearest(roomCenter, free), look: bboxCenter, fov: Infinity, far: 0 };
  const roomy = free.filter((p) => boxes.every((b) => b.corners.every((c) => dist(p, c) >= OVERVIEW_GAP_MM)));
  const facing = (p: Point) => scene.cabinets.every((c) => dot(unit(sub(p, c.center)), c.front) > 0.25);
  const candidates = [roomy.filter(facing), free.filter(facing), roomy, free].find((points) => points.length > 0) ?? free;
  for (const eye of candidates) {
    const look = aimAt(eye, bboxCenter, boxes);
    const fov = fovToFit(eye, EYE_HEIGHT_MM, look, midHeight, boxes);
    const far = dist(eye, bboxCenter);
    if (fov < wide.fov - 0.5 || (fov < wide.fov + 0.5 && far > wide.far)) wide = { eye, look, fov, far };
  }
  const overview = pose("overview", wide.eye, wide.look, midHeight, clampFov(wide.fov, 50, 100));

  const stops = { door, table: atTable, counter, corner, overview };
  return STOP_KEYS.map((key) => stops[key]);
}

/** The room to walk into: a kitchen with cabinets, else the first room that has any. */
export function pickRoom<T extends { doc: { roomType: string }; layout: { cabinets: unknown[] } }>(rooms: T[]): T | null {
  const furnished = rooms.filter((r) => r.layout.cabinets.length > 0);
  return furnished.find((r) => r.doc.roomType === "kitchen") ?? furnished[0] ?? null;
}

export function buildStopScene(doc: RoomDocument, layout: Pick<LayoutDocument, "cabinets" | "countertops" | "objects">): StopScene {
  const polygon = doc.walls.map((w) => w.start);

  const doors = doc.openings.flatMap((o) => {
    const wall = o.type === "door" ? doc.walls.find((w) => w.id === o.wallId) : undefined;
    if (!wall) return [];
    const along = unit(sub(wall.end, wall.start));
    const point = add(wall.start, mul(along, o.offsetMm + o.widthMm / 2));
    const normal = { x: -along.y, y: along.x };
    const inward = pointInPolygon(add(point, mul(normal, 200)), polygon) ? normal : mul(normal, -1);
    return [{ point, inward }];
  });

  const sceneBox = (box: Parameters<typeof boxCorners>[0] & { bottomMm: number; topMm: number }, drawers = false): SceneBox => {
    const corners = boxCorners(box);
    const placement = { xMm: box.origin.x, yMm: box.origin.y, rotationDeg: box.rotationDeg };
    return {
      corners,
      center: mean(corners),
      front: unit(sub(localToPlan(placement, 0, 1000), box.origin)),
      widthMm: box.widthMm,
      bottomMm: box.bottomMm,
      topMm: box.topMm,
      drawers,
    };
  };

  return {
    polygon,
    doors,
    cabinets: layout.cabinets.map((c) => {
      const result = generateCached(c.config, null);
      return sceneBox(cabinetBox(c), result.ok && result.cabinet.parts.some((p) => p.materialSlot === "drawerFront"));
    }),
    countertops: layout.countertops.map((t) => sceneBox(countertopBox(t))),
    tables: (layout.objects ?? []).flatMap((o) => {
      const box = o.catalogId.startsWith("tavoline") ? objectBox(o) : null;
      return box ? [sceneBox(box)] : [];
    }),
  };
}
