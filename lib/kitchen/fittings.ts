import { isFiller } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { validateItem } from "@/features/furniture/layout/collision";
import { cabinetRuns, COUNTERTOP_DEFAULTS, generateCountertops } from "@/features/furniture/layout/countertops";
import { newRoomObject, objectBox, objectsOf, placementForBox, snapObject } from "@/features/furniture/layout/objects";
import { boxCenter, boxCorners, cabinetBox, frame, localToPlan } from "@/features/furniture/layout/placement";
import { DEFAULT_SNAP } from "@/features/furniture/layout/snapping";
import type { LayoutDocument, PlacedCabinet, PlanBox, RoomObject } from "@/features/furniture/layout/types";
import { getCatalogObject, objectSize } from "@/features/furniture/objects/catalog";
import { add, dot, scale, sub } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

import { componentOf } from "./components";
import { KITCHEN_WORDS } from "./labels";
import { inwardOf, sameDirection, wallRunFrame } from "./run-frame";

/*
 * What follows the cabinets: the worktop, and the appliances that belong to one cabinet (sink, hob, oven, hood). They
 * are placed again after every change, so a moved cabinet always takes its appliances with it.
 */

export type MakeId = () => string;

export const DISHWASHER_ID = "pjatalarese-60";
export const DISHWASHER_WIDTH_MM = 600;
const SINK = "lavaman-rubinet";
const HOB = "pllake-gatimi-60";
const OVEN = "furre-60";
const HOOD = "aspirator-60";
export const EXTRACTOR_HOB = "pllake-me-aspirator-80";
export const HOBS: readonly string[] = [HOB, EXTRACTOR_HOB];
const HOSTED: ReadonlySet<string> = new Set([SINK, HOB, OVEN, HOOD, EXTRACTOR_HOB]);

export type HostedMap = ReadonlyMap<string, readonly string[]>;

const byType = (cabinet: PlacedCabinet): readonly string[] => {
  if (cabinet.config.type === "base_sink") return [SINK];
  if (cabinet.config.type === "base_oven") return [HOB, OVEN, HOOD];
  return [];
};

const standsFree = (ctx: RoomContext, { placement: p }: PlacedCabinet) =>
  !ctx.frames.map(wallRunFrame).some((f) => sameDirection(p.rotationDeg, f.rotationDeg) && Math.abs(inwardOf(f, { x: p.xMm, y: p.yMm })) < 60);

/** Appliances a new cabinet comes with. On an island no hood hangs over the hob of a library cabinet: a wide one draws the steam down. */
export function defaultAppliances(ctx: RoomContext, cabinet: PlacedCabinet): readonly string[] {
  const component = componentOf(cabinet.config);
  const list = component?.appliances ?? byType(cabinet);
  if (!component || !list.includes(HOOD) || !standsFree(ctx, cabinet)) return list;
  return list.filter((a) => a !== HOOD).map((a) => (a === HOB && cabinet.config.width >= 800 ? EXTRACTOR_HOB : a));
}

function contains(box: PlanBox, p: Point): boolean {
  const { u, v } = frame(box.rotationDeg);
  const d = sub(p, box.origin);
  const x = dot(d, u);
  const z = dot(d, v);
  return x >= -1 && x <= box.widthMm + 1 && z >= -1 && z <= box.depthMm + 1;
}

/** The base cabinet an appliance belongs to: the one it stands on, in or above. */
function hostOf(layout: LayoutDocument, object: RoomObject): PlacedCabinet | null {
  if (!HOSTED.has(object.catalogId)) return null;
  const box = objectBox(object);
  if (!box) return null;
  return layout.cabinets.find((c) => c.config.type.startsWith("base_") && !isFiller(c.config) && contains(cabinetBox(c), boxCenter(box))) ?? null;
}

export function hostedAppliances(layout: LayoutDocument): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const o of objectsOf(layout)) {
    const host = hostOf(layout, o);
    if (host) out.set(host.id, [...(out.get(host.id) ?? []), o.catalogId]);
  }
  return out;
}

/** Worktops over every run, long enough to cover filler strips up to `maxFillerMm` at the walls. */
export function withWorktops(ctx: RoomContext, layout: LayoutDocument, makeId: MakeId, maxFillerMm = 300): LayoutDocument {
  const runs = cabinetRuns(layout);
  const countertops = generateCountertops(layout, makeId).map((top, i) => {
    const first = runs[i][0];
    const box = { ...cabinetBox(first), origin: { x: top.placement.xMm, y: top.placement.yMm }, widthMm: top.lengthMm };
    const overhangAt = (side: "left" | "right") => Math.max(fillerAt(ctx, layout, box, side, maxFillerMm), cornerAt(layout, box, side, maxFillerMm));
    return {
      ...top,
      name: KITCHEN_WORDS.worktop(i + 1),
      overhang: { ...top.overhang, left: overhangAt("left"), right: overhangAt("right") },
    };
  });
  return { ...layout, countertops };
}

/** Free distance from a box's side to the next wall or cabinet; 0 when there is neither within `maxMm`. */
function fillerAt(ctx: RoomContext, layout: LayoutDocument, box: PlanBox, side: "left" | "right", maxMm: number): number {
  const { u, v } = frame(box.rotationDeg);
  const dir = side === "left" ? scale(u, -1) : u;
  const from = add(box.origin, add(scale(v, box.depthMm / 2), side === "left" ? { x: 0, y: 0 } : scale(u, box.widthMm)));
  let best = Infinity;
  for (const f of ctx.frames) {
    const facing = dot(dir, f.n);
    if (facing > -0.999) continue;
    const distance = dot(sub(from, f.wall.start), f.n);
    if (distance < -1) continue;
    const hit = add(from, scale(dir, distance));
    const d = sub(hit, f.wall.start);
    const wall = sub(f.wall.end, f.wall.start);
    const t = dot(d, wall) / dot(wall, wall);
    if (t >= -0.001 && t <= 1.001) best = Math.min(best, distance);
  }
  if (!(best <= maxMm)) return 0;
  const strip: PlanBox = { ...box, origin: side === "left" ? add(box.origin, scale(u, -best)) : add(box.origin, scale(u, box.widthMm)), widthMm: best };
  const center = boxCenter(strip);
  return layout.cabinets.some((c) => !c.config.type.startsWith("wall_") && contains(cabinetBox(c), center)) ? 0 : Math.max(0, Math.round(best));
}

/** Free distance from a box's side to the worktop (or tall unit) of the run around the corner. */
function cornerAt(layout: LayoutDocument, box: PlanBox, side: "left" | "right", maxMm: number): number {
  const { u, v } = frame(box.rotationDeg);
  const dir = side === "left" ? scale(u, -1) : u;
  const from = side === "left" ? box.origin : add(box.origin, scale(u, box.widthMm));
  const distances = layout.cabinets.flatMap((c) => {
    if (c.config.type.startsWith("wall_") || isFiller(c.config)) return [];
    const other = cabinetBox(c);
    if (Math.abs(dot(frame(other.rotationDeg).u, u)) > 0.01) return [];
    const corners = boxCorners(other).map((p) => sub(p, from));
    const inward = corners.map((p) => dot(p, v));
    if (Math.max(...inward) <= 1 || Math.min(...inward) >= box.depthMm - 1) return [];
    const distance = Math.min(...corners.map((p) => dot(p, dir)));
    return distance < -1 ? [] : [distance - (c.config.type.startsWith("base_") ? COUNTERTOP_DEFAULTS.overhang.front : 0)];
  });
  const nearest = Math.min(...distances);
  return nearest <= maxMm ? Math.max(0, Math.round(nearest)) : 0;
}

/**
 * Removes and places again every appliance that belongs to a cabinet. `hosted` says which ones each cabinet has;
 * cabinets that are new or changed kind get the defaults of their kind. Ids are reused so saved rows are updated.
 */
export function withAppliances(ctx: RoomContext, before: LayoutDocument, layout: LayoutDocument, makeId: MakeId, hosted?: HostedMap): LayoutDocument {
  const previous = hosted ?? hostedAppliances(before);
  const typeBefore = new Map(before.cabinets.map((c) => [c.id, c.config.type]));
  const mine = objectsOf(before).filter((o) => hostOf(before, o));
  const mineIds = new Set(mine.map((o) => o.id));
  const spare = [...mine];
  let next: LayoutDocument = { ...layout, objects: objectsOf(layout).filter((o) => !mineIds.has(o.id)) };

  for (const cabinet of layout.cabinets) {
    const sameKind = typeBefore.get(cabinet.id) === cabinet.config.type;
    const wanted = hosted?.get(cabinet.id) ?? (sameKind ? (previous.get(cabinet.id) ?? []) : defaultAppliances(ctx, cabinet));
    for (const catalogId of wanted) {
      const reuse = spare.findIndex((o) => o.catalogId === catalogId);
      const id = reuse >= 0 ? spare.splice(reuse, 1)[0].id : makeId();
      const object = placeOn(ctx, next, cabinet, catalogId, id);
      if (!object) continue;
      const candidate = { ...next, objects: [...objectsOf(next), object] };
      if (validateItem(ctx, candidate, object.id).length === 0) next = candidate;
    }
  }
  return next;
}

function placeOn(ctx: RoomContext, layout: LayoutDocument, cabinet: PlacedCabinet, catalogId: string, id: string): RoomObject | null {
  const entry = getCatalogObject(catalogId);
  if (!entry) return null;
  const box = cabinetBox(cabinet);
  const object = newRoomObject(catalogId, id, entry.name, ctx.doc.ceilingHeightMm, { rotationDeg: box.rotationDeg });
  if (!object) return null;
  if (entry.mounting === "wall") {
    const origin = localToPlan(cabinet.placement, (box.widthMm - objectSize(entry).width) / 2, 0);
    return { ...object, placement: placementForBox(entry, origin, box.rotationDeg, entry.defaultElevationMm) };
  }
  return { ...object, placement: snapObject(ctx, layout, object, boxCenter(box), DEFAULT_SNAP).placement };
}

export function dishwasherAt(id: string, placement: RoomObject["placement"]): RoomObject {
  return { id, catalogId: DISHWASHER_ID, name: `${KITCHEN_WORDS.kinds.dishwasher} 60`, placement, allowOverlap: false };
}
