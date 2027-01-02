import { isFiller, isLCorner } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { validateItem } from "@/features/furniture/layout/collision";
import { COUNTERTOP_DEFAULTS, generateCountertops } from "@/features/furniture/layout/countertops";
import { fitsCabinetNiche, newRoomObject, objectBox, objectsOf, placementForBox, snapObject } from "@/features/furniture/layout/objects";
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
export const EXTRACTOR_HOB = "pllake-me-aspirator-80";
/** Models that can stand in for each other; the first one is what a cabinet comes with. */
const MODELS = {
  sink: ["lavaman-rubinet", "lavaman-nen-banak", "lavaman-i-zi", "lavaman-1", "lavaman-1-5", "lavaman-2"],
  hob: ["pllake-gatimi-60", "induksion-60", "induksion-80", "induksion-90", EXTRACTOR_HOB],
  hood: ["aspirator-60", "aspirator-90"],
  oven: ["furre-60", "furre-zeze-60"],
  compact: ["makine-kafeje-45", "furre-kompakte-45"],
  microwave: ["mikrovale-60"],
} as const satisfies Record<string, readonly string[]>;
const [SINK, HOB, HOOD, OVEN] = [MODELS.sink[0], MODELS.hob[0], MODELS.hood[0], MODELS.oven[0]];
export const HOBS: readonly string[] = MODELS.hob;
const HOSTED: ReadonlySet<string> = new Set(Object.values(MODELS).flat());

const groupOf = (catalogId: string): readonly string[] => Object.values(MODELS).find((ids: readonly string[]) => ids.includes(catalogId)) ?? [];
const fitsWidth = (catalogId: string, widthMm: number) => objectSize(getCatalogObject(catalogId)!).width <= widthMm;

/** The models that this appliance of a cabinet can be changed for, itself included; none is wider than the cabinet. */
export const alternatives = (catalogId: string, widthMm: number) => groupOf(catalogId).filter((id) => id === catalogId || fitsWidth(id, widthMm));

/** A model that no cabinet comes with by itself, so somebody chose it. */
export const isChosenModel = (catalogId: string) => catalogId !== EXTRACTOR_HOB && groupOf(catalogId).indexOf(catalogId) > 0;

/** Appliances this cabinet should have and does not: none was placed when it was made, or there was no room for it. */
export function missingAppliances(ctx: RoomContext, cabinet: PlacedCabinet, hosted: readonly string[]): readonly string[] {
  return defaultAppliances(ctx, cabinet).filter((id) => !hosted.some((h) => groupOf(id).includes(h)) && !(id === HOOD && hosted.includes(EXTRACTOR_HOB)));
}

/** What a cabinet keeps when its width changes: a model that got too wide gives way to the ordinary one. */
export const keptModels = (cabinet: PlacedCabinet, ids: readonly string[]): readonly string[] =>
  ids.map((id) => (fitsWidth(id, cabinet.config.width) || id === EXTRACTOR_HOB ? id : (groupOf(id)[0] ?? id)));

export type HostedMap = ReadonlyMap<string, readonly string[]>;

const NICHE_MODELS: Record<number, string> = { 595: OVEN, 450: MODELS.compact[0], 380: MODELS.microwave[0] };

const byType = (cabinet: PlacedCabinet): readonly string[] => {
  if (cabinet.config.type === "base_sink") return [SINK];
  if (cabinet.config.type === "base_oven") return [HOB, OVEN, HOOD];
  // What each niche is made for.
  if (cabinet.config.type === "tall_oven") return cabinet.config.sections.flatMap((s) => (s.front === "niche" ? (NICHE_MODELS[s.height ?? 0] ?? []) : []));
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

/** The cabinet an appliance belongs to: the base cabinet it stands on, in or above, or the one it is built into. */
function hostOf(layout: Pick<LayoutDocument, "cabinets">, object: RoomObject): PlacedCabinet | null {
  if (!HOSTED.has(object.catalogId)) return null;
  const box = objectBox(object);
  if (!box) return null;
  const builtIn = getCatalogObject(object.catalogId)?.mounting === "built-in-niche";
  const holds = (c: PlacedCabinet) => (c.config.type.startsWith("base_") && (!builtIn || object.catalogId === OVEN)) || (builtIn && fitsCabinetNiche(object, c));
  return layout.cabinets.find((c) => !isFiller(c.config) && contains(cabinetBox(c), boxCenter(box)) && holds(c)) ?? null;
}

export function hostedAppliances(layout: Pick<LayoutDocument, "cabinets" | "objects">): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const o of layout.objects ?? []) {
    const host = hostOf(layout, o);
    if (host) out.set(host.id, [...(out.get(host.id) ?? []), o.catalogId]);
  }
  return out;
}

/** Worktops over every run, long enough to cover filler strips up to `maxFillerMm` at the walls. */
export function withWorktops(ctx: RoomContext, layout: LayoutDocument, makeId: MakeId, maxFillerMm = 300): LayoutDocument {
  const countertops = generateCountertops(layout, makeId).map((top, i) => {
    const { xMm, yMm, elevationMm, rotationDeg } = top.placement;
    const box = { origin: { x: xMm, y: yMm }, rotationDeg, widthMm: top.lengthMm, depthMm: top.depthMm, bottomMm: 0, topMm: elevationMm };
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
    // The worktop on the arm of an L-shaped corner ends with the arm: it has no overhang there.
    const distance = Math.min(...corners.map((p) => dot(p, dir)));
    return distance < -1 ? [] : [distance - (c.config.type.startsWith("base_") && !isLCorner(c.config) ? COUNTERTOP_DEFAULTS.overhang.front : 0)];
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
    const wanted = hosted?.get(cabinet.id) ?? (sameKind ? keptModels(cabinet, previous.get(cabinet.id) ?? []) : defaultAppliances(ctx, cabinet));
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
