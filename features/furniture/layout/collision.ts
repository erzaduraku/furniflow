import { dot, inwardNormal, orientation, pointAlongWall, pointInPolygon, polygonOf, segmentsIntersect, wallDirection } from "@/features/rooms/calculations/geometry";
import { OBSTACLE_SPECS, obstacleFootprint } from "@/features/rooms/calculations/obstacles";
import type { ObstacleType, Opening, Point, RoomDocument, Wall } from "@/features/rooms/types";

import { issueText } from "../engine-text";
import { getCatalogObject } from "../objects/catalog";
import { UNDER_WORKTOP_ID } from "./countertops";
import { fitsCabinetNiche, isBelowSurface, objectBox, objectsOf, supportingCountertop } from "./objects";
import { boxCenter, boxCorners, cabinetBox, countertopBox, frame, generateCached, originForCenter } from "./placement";
import type { LayoutDocument, LayoutIssue, PlacedCabinet, PlanBox, RoomObject } from "./types";

/*
 * Basic collision detection between oriented boxes (plan rectangle + vertical extent). Touching is allowed (flush
 * cabinets, a back on a wall); only penetration deeper than TOLERANCE_MM counts.
 */

export const TOLERANCE_MM = 1;

/** Obstacles cabinets must not intersect. Services (sockets, switches, water, drainage, vents) are expected behind furniture. */
const BLOCKING_OBSTACLES: ReadonlySet<ObstacleType> = new Set(["column", "beam", "pipe", "radiator", "window_sill", "other"]);

/** Depth kept clear in front of doors and passages that do not swing into the room. */
const PASSAGE_CLEARANCE_MM = 100;
/** Depth in front of a window: anything standing against the wall at window height blocks it. */
const WINDOW_CLEARANCE_MM = 50;

export type WallFrame = { wall: Wall; rotationDeg: number; u: Point; n: Point; /** u points along the wall direction. */ forward: boolean };

/** Rotation that puts a cabinet's back on the wall with its front facing into the room. */
export function wallFrame(wall: Wall, orient: number): WallFrame {
  const n = inwardNormal(wall, orient);
  const rotationDeg = (((Math.atan2(-n.x, n.y) * 180) / Math.PI) % 360 + 360) % 360;
  const { u } = frame(rotationDeg);
  return { wall, rotationDeg, u, n, forward: dot(u, wallDirection(wall)) > 0 };
}

/** Box standing on a wall between `along0` and `along1` (from the wall start), `depth` into the room. */
export function wallBox(f: WallFrame, along0: number, along1: number, depth: number, bottomMm: number, topMm: number): PlanBox {
  const origin = pointAlongWall(f.wall, f.forward ? along0 : along1);
  return { origin, rotationDeg: f.rotationDeg, widthMm: along1 - along0, depthMm: depth, bottomMm, topMm };
}

export type KeepClear = { id: string; label: string; kind: "opening" | "obstacle"; /** A window: a tap may stand in front of it. */ window?: boolean; box: PlanBox };

export type RoomContext = { doc: RoomDocument; orient: 1 | -1 | 0; polygon: Point[]; frames: WallFrame[]; keepClear: KeepClear[] };

function openingZone(opening: Opening, f: WallFrame): PlanBox {
  if (opening.type === "window") {
    return wallBox(f, opening.offsetMm, opening.offsetMm + opening.widthMm, WINDOW_CLEARANCE_MM, opening.sillHeightMm, opening.sillHeightMm + opening.heightMm);
  }
  const hinged = opening.type === "door" && opening.opensInward && (opening.swing === "left" || opening.swing === "right" || opening.swing === "double");
  const leaf = opening.swing === "double" ? opening.widthMm / 2 : opening.widthMm;
  return wallBox(f, opening.offsetMm, opening.offsetMm + opening.widthMm, hinged ? leaf : PASSAGE_CLEARANCE_MM, 0, opening.sillHeightMm + opening.heightMm);
}

const OPENING_LABELS: Record<Opening["type"], string> = { door: "një derë", window: "një dritare", passage: "një kalim", other: "një hapje" };

/** Everything about the room the layout checks need; build once per room document. */
export function roomContext(doc: RoomDocument): RoomContext {
  const orient = orientation(doc.walls);
  const frames = doc.walls.map((w) => wallFrame(w, orient));
  const keepClear: KeepClear[] = [];
  for (const o of doc.openings) {
    const f = frames.find((x) => x.wall.id === o.wallId);
    if (f) keepClear.push({ id: o.id, kind: "opening", window: o.type === "window", label: OPENING_LABELS[o.type], box: openingZone(o, f) });
  }
  for (const o of doc.obstacles) {
    if (!BLOCKING_OBSTACLES.has(o.type)) continue;
    const fp = obstacleFootprint(o, doc.walls, orient);
    keepClear.push({
      id: o.id,
      kind: "obstacle",
      label: o.label ?? OBSTACLE_SPECS[o.type].label,
      box: { origin: originForCenter(fp.center, fp.widthMm, fp.depthMm, fp.rotationDeg), rotationDeg: fp.rotationDeg, widthMm: fp.widthMm, depthMm: fp.depthMm, bottomMm: o.zMm, topMm: o.zMm + o.heightMm },
    });
  }
  return { doc, orient, polygon: polygonOf(doc.walls), frames, keepClear };
}

// ---------------------------------------------------------------------------- primitives

function project(corners: Point[], axis: Point): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const c of corners) {
    const d = dot(c, axis);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/** Separating-axis test; true when the boxes penetrate each other by more than `tolerance` (touching is fine). */
export function boxesOverlap(a: PlanBox, b: PlanBox, tolerance = TOLERANCE_MM): boolean {
  if (Math.min(a.topMm, b.topMm) - Math.max(a.bottomMm, b.bottomMm) <= tolerance) return false;
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  const fa = frame(a.rotationDeg);
  const fb = frame(b.rotationDeg);
  for (const axis of [fa.u, fa.v, fb.u, fb.v]) {
    const [a0, a1] = project(ca, axis);
    const [b0, b1] = project(cb, axis);
    if (Math.min(a1, b1) - Math.max(a0, b0) <= tolerance) return false;
  }
  return true;
}

/** "inside": fully in the room; "wall": partly through a wall; "outside": the centre is outside the room. */
export function roomFit(ctx: RoomContext, box: PlanBox): "inside" | "wall" | "outside" {
  const { u, v } = frame(box.rotationDeg);
  const inset: PlanBox = {
    ...box,
    origin: { x: box.origin.x + (u.x + v.x) * TOLERANCE_MM, y: box.origin.y + (u.y + v.y) * TOLERANCE_MM },
    widthMm: Math.max(box.widthMm - 2 * TOLERANCE_MM, 0),
    depthMm: Math.max(box.depthMm - 2 * TOLERANCE_MM, 0),
  };
  if (!pointInPolygon(boxCenter(box), ctx.polygon, 0)) return "outside";
  const corners = boxCorners(inset);
  if (corners.some((c) => !pointInPolygon(c, ctx.polygon, 0))) return "wall";
  const n = ctx.polygon.length;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < n; j++) {
      if (segmentsIntersect(corners[i], corners[(i + 1) % 4], ctx.polygon[j], ctx.polygon[(j + 1) % n])) return "wall";
    }
  }
  return "inside";
}

// ---------------------------------------------------------------------------- layout validation

type Entry = { id: string; name: string; box: PlanBox; allowOverlap: boolean } & (
  | { kind: "cabinet"; cabinet: PlacedCabinet }
  | { kind: "countertop" }
  | { kind: "object"; object: RoomObject }
);

/** Objects with an unknown catalog id have no box: they are reported (see `unknownObjectIssues`), not checked. */
function entries(layout: LayoutDocument): Entry[] {
  const out: Entry[] = [
    ...layout.cabinets.map((c) => ({ id: c.id, name: c.name, box: cabinetBox(c), allowOverlap: c.allowOverlap, kind: "cabinet" as const, cabinet: c })),
    ...layout.countertops.map((t) => ({ id: t.id, name: t.name, box: countertopBox(t), allowOverlap: false, kind: "countertop" as const })),
  ];
  for (const o of objectsOf(layout)) {
    const box = objectBox(o);
    if (box) out.push({ id: o.id, name: o.name, box, allowOverlap: o.allowOverlap, kind: "object", object: o });
  }
  return out;
}

/**
 * Overlaps that are not collisions: explicit exceptions, countertop joints, an appliance in its cabinet niche, and an
 * object on a worktop with the slab and the base cabinets below it.
 */
function overlapAllowed(a: Entry, b: Entry, layout: LayoutDocument): boolean {
  if (a.allowOverlap || b.allowOverlap || (a.kind === "countertop" && b.kind === "countertop")) return true;
  const o = a.kind === "object" ? a : b.kind === "object" ? b : null;
  const other = o === a ? b : a;
  if (!o || o.kind !== "object") return false;
  // The front of a dishwasher covers the machine.
  if (other.kind === "cabinet" && other.cabinet.config.filler?.kind === "dishwasher" && o.object.catalogId === UNDER_WORKTOP_ID) return true;
  const mounting = getCatalogObject(o.object.catalogId)?.mounting;
  if (mounting === "built-in-niche") return other.kind === "cabinet" && fitsCabinetNiche(o.object, other.cabinet);
  if (mounting === "on-worktop" && supportingCountertop(o.object, layout)) {
    return other.kind === "countertop" || (other.kind === "cabinet" && isBelowSurface(other.cabinet, o.object.placement.elevationMm));
  }
  return false;
}

function supportIssues(e: Entry, layout: LayoutDocument): LayoutIssue[] {
  if (e.kind !== "object" || getCatalogObject(e.object.catalogId)?.mounting !== "on-worktop" || supportingCountertop(e.object, layout)) return [];
  return [{ key: `support:${e.id}`, kind: "support", itemId: e.id, message: `"${e.name}" duhet të qëndrojë mbi një banak.` }];
}

function unknownObjectIssues(layout: LayoutDocument): LayoutIssue[] {
  return objectsOf(layout)
    .filter((o) => !getCatalogObject(o.catalogId))
    .map((o) => ({ key: `unknown:${o.id}`, kind: "unknown" as const, itemId: o.id, message: `"${o.name}": objekti "${o.catalogId}" nuk ekziston më në katalog.` }));
}

function placementIssues(ctx: RoomContext, e: Entry): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const fit = roomFit(ctx, e.box);
  if (fit === "outside") issues.push({ key: `outside:${e.id}`, kind: "outside", itemId: e.id, message: `"${e.name}" është jashtë dhomës.` });
  else if (fit === "wall") issues.push({ key: `wall:${e.id}`, kind: "wall", itemId: e.id, message: `"${e.name}" kalon përmes murit.` });
  if (e.box.topMm > ctx.doc.ceilingHeightMm + TOLERANCE_MM) {
    issues.push({ key: `ceiling:${e.id}`, kind: "outside", itemId: e.id, message: `"${e.name}" është më lart se tavani (${ctx.doc.ceilingHeightMm} mm).` });
  }
  const tap = e.kind === "object" && /^(lavaman|rubinet)-/.test(e.object.catalogId);
  for (const k of ctx.keepClear) {
    if (!(k.window && tap) && boxesOverlap(e.box, k.box)) {
      issues.push({ key: `${k.kind}:${e.id}:${k.id}`, kind: k.kind, itemId: e.id, message: k.kind === "opening" ? `"${e.name}" bllokon ${k.label}.` : `"${e.name}" përplaset me pengesën "${k.label}".` });
    }
  }
  return issues;
}

/** Every problem of the layout; an empty list means it may be saved. */
export function validateLayout(ctx: RoomContext, layout: LayoutDocument): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  for (const c of layout.cabinets) {
    const result = generateCached(c.config);
    if (!result.ok) issues.push({ key: `config:${c.id}`, kind: "config", itemId: c.id, message: `"${c.name}": ${issueText(result.errors[0])}` });
  }
  issues.push(...unknownObjectIssues(layout));
  const all = entries(layout);
  for (const e of all) issues.push(...placementIssues(ctx, e), ...supportIssues(e, layout));
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      // Countertops meet at corners; their joints are a fabrication detail, not a collision.
      if (overlapAllowed(a, b, layout)) continue;
      if (boxesOverlap(a.box, b.box)) {
        issues.push({ key: `overlap:${a.id}:${b.id}`, kind: "overlap", itemId: b.id, message: `"${b.name}" mbivendoset me "${a.name}".` });
      }
    }
  }
  return issues;
}

/** Problems of one item only (cheap; used while searching for a free spot). */
export function validateItem(ctx: RoomContext, layout: LayoutDocument, id: string): LayoutIssue[] {
  const all = entries(layout);
  const e = all.find((x) => x.id === id);
  if (!e) return [];
  const issues = [...placementIssues(ctx, e), ...supportIssues(e, layout)];
  const cabinet = layout.cabinets.find((c) => c.id === id);
  const result = cabinet && generateCached(cabinet.config);
  if (result && !result.ok) issues.push({ key: `config:${id}`, kind: "config", itemId: id, message: `"${e.name}": ${issueText(result.errors[0])}` });
  for (const o of all) {
    if (o.id === id || overlapAllowed(e, o, layout)) continue;
    if (boxesOverlap(e.box, o.box)) issues.push({ key: `overlap:${o.id}:${id}`, kind: "overlap", itemId: id, message: `"${e.name}" mbivendoset me "${o.name}".` });
  }
  return issues;
}

/** Problems involving one item (either side of an overlap). */
export const issuesOf = (issues: LayoutIssue[], id: string) => issues.filter((i) => i.itemId === id || i.key.includes(`:${id}`));

export function newLayoutIssues(before: LayoutIssue[], after: LayoutIssue[]): LayoutIssue[] {
  const known = new Set(before.map((i) => i.key));
  return after.filter((i) => !known.has(i.key));
}
