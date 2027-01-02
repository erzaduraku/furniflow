import { add, dot, normalizeDegrees, scale, sub } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

import { DEFAULT_WORKTOP_SURFACE_MM, getCatalogObject, objectSize, type CatalogObject } from "../objects/catalog";
import type { RoomContext } from "./collision";
import { boxCenter, cabinetBox, categoryOf, countertopBox, frame, generateCached, localToPlan, originForCenter, roundPlacement } from "./placement";
import { snapFootprint, type Guide, type SnapSettings } from "./snapping";
import type { LayoutDocument, PlacedCabinet, Placement, PlanBox, RoomObject } from "./types";

/*
 * Fixed objects in the layout: geometry from the catalog bounds (never from the model), immutable operations and
 * snapping. Objects reuse the cabinet placement (origin, clockwise rotation, elevation) and the same plan boxes, so
 * collision checks, the walkthrough and the scene treat them like any other layout item.
 */

/** Slack for appliance fronts that cover the cabinet panels around a niche. */
const NICHE_SLACK_MM = 20;
const TOLERANCE_MM = 1;

export const objectsOf = (layout: LayoutDocument): RoomObject[] => layout.objects ?? [];

/** Bounding box of the object in the room; null when its catalog entry is unknown. */
export function objectBox(o: Pick<RoomObject, "catalogId" | "placement">): PlanBox | null {
  const c = getCatalogObject(o.catalogId);
  if (!c) return null;
  const { min, max } = c.bounds;
  const p = o.placement;
  return { origin: localToPlan(p, min[0], min[2]), rotationDeg: p.rotationDeg, widthMm: max[0] - min[0], depthMm: max[2] - min[2], bottomMm: p.elevationMm + min[1], topMm: p.elevationMm + max[1] };
}

/** Placement whose bounding box has its rear-left corner at `boxOrigin`. */
export function placementForBox(c: Pick<CatalogObject, "bounds">, boxOrigin: Point, rotationDeg: number, elevationMm: number): Placement {
  const { u, v } = frame(rotationDeg);
  const origin = sub(boxOrigin, add(scale(u, c.bounds.min[0]), scale(v, c.bounds.min[2])));
  return roundPlacement({ xMm: origin.x, yMm: origin.y, elevationMm, rotationDeg });
}

/** Elevation of a new object: the ceiling, the standard worktop surface, a wall height, or the floor. */
export function initialElevation(c: CatalogObject, ceilingHeightMm: number): number {
  if (c.mounting === "ceiling") return ceilingHeightMm;
  if (c.mounting === "on-worktop") return DEFAULT_WORKTOP_SURFACE_MM;
  return c.defaultElevationMm;
}

export function newRoomObject(catalogId: string, id: string, name: string, ceilingHeightMm: number, placement?: Partial<Placement>): RoomObject | null {
  const c = getCatalogObject(catalogId);
  if (!c) return null;
  return {
    id,
    catalogId,
    name: name.slice(0, 120),
    placement: roundPlacement({ xMm: 0, yMm: 0, rotationDeg: 0, elevationMm: initialElevation(c, ceilingHeightMm), ...placement }),
    allowOverlap: false,
  };
}

/** "Frigorifer 60 2" when "Frigorifer 60 1" exists. */
export function nextObjectName(layout: LayoutDocument, c: CatalogObject): string {
  const n = objectsOf(layout).filter((o) => o.name.startsWith(`${c.name} `)).length + 1;
  return `${c.name} ${n}`.slice(0, 120);
}

// ---------------------------------------------------------------------------- operations

export const addObject = (layout: LayoutDocument, object: RoomObject): LayoutDocument => ({ ...layout, objects: [...objectsOf(layout), object] });

export function updateObject(layout: LayoutDocument, id: string, edit: (o: RoomObject) => RoomObject): LayoutDocument {
  let changed = false;
  const objects = objectsOf(layout).map((o) => {
    if (o.id !== id) return o;
    const next = edit(o);
    if (next !== o) changed = true;
    return next;
  });
  return changed ? { ...layout, objects } : layout;
}

export function setObjectPlacement(layout: LayoutDocument, id: string, placement: Placement): LayoutDocument {
  const p = roundPlacement(placement);
  return updateObject(layout, id, (o) =>
    o.placement.xMm === p.xMm && o.placement.yMm === p.yMm && o.placement.elevationMm === p.elevationMm && o.placement.rotationDeg === p.rotationDeg ? o : { ...o, placement: p },
  );
}

/** Rotates about the footprint centre (like cabinets). */
export function rotateObject(o: RoomObject, deltaDeg: number): Placement {
  const c = getCatalogObject(o.catalogId);
  const box = objectBox(o);
  if (!c || !box) return o.placement;
  const rotationDeg = normalizeDegrees(o.placement.rotationDeg + deltaDeg);
  const origin = originForCenter(boxCenter(box), box.widthMm, box.depthMm, rotationDeg);
  return placementForBox(c, origin, rotationDeg, o.placement.elevationMm);
}

/** Copy with a new id, to the right of the original. */
export function duplicateObject(layout: LayoutDocument, id: string, newId: string, spacingMm = 0): LayoutDocument {
  const source = objectsOf(layout).find((o) => o.id === id);
  const c = source && getCatalogObject(source.catalogId);
  if (!source || !c) return layout;
  const { u } = frame(source.placement.rotationDeg);
  const origin = add({ x: source.placement.xMm, y: source.placement.yMm }, scale(u, objectSize(c).width + spacingMm));
  return addObject(layout, { ...source, id: newId, name: `${source.name} (kopje)`.slice(0, 120), placement: roundPlacement({ ...source.placement, xMm: origin.x, yMm: origin.y }) });
}

// ---------------------------------------------------------------------------- niches and worktops

/** Point in cabinet space (x along the width, z back → front) of a plan point. */
function toLocal(placement: Pick<Placement, "xMm" | "yMm" | "rotationDeg">, p: Point): { x: number; z: number } {
  const { u, v } = frame(placement.rotationDeg);
  const d = sub(p, { x: placement.xMm, y: placement.yMm });
  return { x: dot(d, u), z: dot(d, v) };
}

const sameRotation = (a: number, b: number) => {
  const d = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return Math.min(d, 360 - d) < 0.5;
};

/** Open niches of a cabinet (sections without fronts), in cabinet space: outer width, the section's vertical opening. */
export function cabinetNiches(cabinet: PlacedCabinet): { x0: number; x1: number; y0: number; y1: number }[] {
  const result = generateCached(cabinet.config);
  if (!result.ok) return [];
  const { width } = result.cabinet.dimensions.external;
  return cabinet.config.sections.flatMap((s, i) => {
    const layout = result.cabinet.dimensions.sections[i];
    return s.front === "niche" && layout ? [{ x0: 0, x1: width, y0: layout.y0, y1: layout.y1 }] : [];
  });
}

/** True when a built-in object stands in one of the cabinet's niches (same orientation, inside its opening). */
export function fitsCabinetNiche(object: RoomObject, cabinet: PlacedCabinet): boolean {
  const c = getCatalogObject(object.catalogId);
  if (!c || c.mounting !== "built-in-niche" || !sameRotation(object.placement.rotationDeg, cabinet.placement.rotationDeg)) return false;
  const local = toLocal(cabinet.placement, { x: object.placement.xMm, y: object.placement.yMm });
  const x0 = local.x + c.bounds.min[0];
  const x1 = local.x + c.bounds.max[0];
  const back = local.z + c.bounds.min[2];
  const y0 = object.placement.elevationMm - cabinet.placement.elevationMm + c.bounds.min[1];
  const y1 = y0 + objectSize(c).height;
  if (back < -TOLERANCE_MM) return false;
  return cabinetNiches(cabinet).some((n) => x0 >= n.x0 - TOLERANCE_MM && x1 <= n.x1 + TOLERANCE_MM && y0 >= n.y0 - NICHE_SLACK_MM && y1 <= n.y1 + NICHE_SLACK_MM);
}

/** Countertop an on-worktop object stands on: its origin on the slab surface and its footprint over the slab. */
export function supportingCountertop(object: RoomObject, layout: LayoutDocument): string | null {
  const c = getCatalogObject(object.catalogId);
  const box = objectBox(object);
  if (!c || !box || c.mounting !== "on-worktop") return null;
  for (const t of layout.countertops) {
    const slab = countertopBox(t);
    if (Math.abs(slab.topMm - object.placement.elevationMm) > TOLERANCE_MM) continue;
    if (footprintInside(objectFootprintOnSurface(object, c), slab)) return t.id;
  }
  return null;
}

/** The part of the object that rests on the surface (y ≥ 0 excluded: a faucet behind the sink may overhang the slab). */
function objectFootprintOnSurface(o: RoomObject, c: CatalogObject): Point[] {
  const { min, max } = c.bounds;
  // The worktop part is the object's own outline at the surface: the full width, from its origin to its front.
  const z0 = Math.max(min[2], 0);
  return [localToPlan(o.placement, min[0], z0), localToPlan(o.placement, max[0], z0), localToPlan(o.placement, max[0], max[2]), localToPlan(o.placement, min[0], max[2])];
}

function footprintInside(points: Point[], box: PlanBox): boolean {
  const p = { xMm: box.origin.x, yMm: box.origin.y, rotationDeg: box.rotationDeg };
  return points.every((pt) => {
    const l = toLocal(p, pt);
    return l.x >= -TOLERANCE_MM && l.x <= box.widthMm + TOLERANCE_MM && l.z >= -TOLERANCE_MM && l.z <= box.depthMm + TOLERANCE_MM;
  });
}

// ---------------------------------------------------------------------------- snapping

export type ObjectSnapResult = { placement: Placement; guides: Guide[]; wallId: string | null };

/** Base cabinets an on-worktop object prefers to be centred over. */
const worktopHost = (catalogId: string) => (catalogId.startsWith("lavaman") ? "base_sink" : /^(pllake|induksion)-/.test(catalogId) ? "base_oven" : null);

function inBox(box: PlanBox, p: Point): boolean {
  const l = toLocal({ xMm: box.origin.x, yMm: box.origin.y, rotationDeg: box.rotationDeg }, p);
  return l.x >= 0 && l.x <= box.widthMm && l.z >= 0 && l.z <= box.depthMm;
}

/**
 * Where an object dragged so that its footprint centre is at `desiredCenter` ends up: into a cabinet niche, onto a
 * countertop, against a wall, at the ceiling, or on the floor next to walls and cabinets.
 */
export function snapObject(ctx: RoomContext, layout: LayoutDocument, object: RoomObject, desiredCenter: Point, settings: SnapSettings): ObjectSnapResult {
  const c = getCatalogObject(object.catalogId);
  if (!c) return { placement: object.placement, guides: [], wallId: null };
  const size = objectSize(c);

  if (settings.enabled && c.mounting === "built-in-niche") {
    for (const cab of layout.cabinets) {
      if (!inBox(cabinetBox(cab), desiredCenter)) continue;
      // A tower has several: the lowest free one it fits in, so a microwave leaves the oven its place.
      const taken = objectsOf(layout).filter((o) => o.id !== object.id && fitsCabinetNiche(o, cab)).map((o) => o.placement.elevationMm - cab.placement.elevationMm);
      const isTaken = (n: { y0: number; y1: number }) => taken.some((y) => y >= n.y0 - NICHE_SLACK_MM && y < n.y1 - NICHE_SLACK_MM);
      for (const n of [...cabinetNiches(cab)].sort((a, b) => Number(isTaken(a)) - Number(isTaken(b)) || a.y1 - a.y0 - (b.y1 - b.y0))) {
        if (n.y1 - n.y0 + 2 * NICHE_SLACK_MM < size.height || n.x1 - n.x0 < size.width - TOLERANCE_MM) continue;
        const x = (n.x0 + n.x1 - size.width) / 2 - c.bounds.min[0];
        const origin = localToPlan(cab.placement, x, -c.bounds.min[2]);
        const elevationMm = cab.placement.elevationMm + n.y0 - c.bounds.min[1];
        return { placement: roundPlacement({ xMm: origin.x, yMm: origin.y, elevationMm, rotationDeg: cab.placement.rotationDeg }), guides: [], wallId: null };
      }
    }
  }

  if (settings.enabled && c.mounting === "on-worktop") {
    for (const t of layout.countertops) {
      const slab = countertopBox(t);
      if (!inBox(slab, desiredCenter)) continue;
      const rotationDeg = t.placement.rotationDeg;
      const { u, v } = frame(rotationDeg);
      // Along the run: centred over a matching cabinet below, else where the pointer is. Across: centred on the slab.
      const host = layout.cabinets.find((cab) => worktopHost(c.id) === cab.config.type && sameRotation(cab.placement.rotationDeg, rotationDeg) && inBox(cabinetBox(cab), desiredCenter));
      const along = host ? dot(boxCenter(cabinetBox(host)), u) : dot(desiredCenter, u);
      const across = dot(boxCenter(slab), v);
      const center = add(scale(u, along), scale(v, across));
      const placement = placementForBox(c, originForCenter(center, size.width, size.depth, rotationDeg), rotationDeg, slab.topMm);
      return { placement, guides: [], wallId: null };
    }
  }

  if (c.mounting === "ceiling") {
    const origin = originForCenter(desiredCenter, size.width, size.depth, object.placement.rotationDeg);
    const grid = settings.enabled && settings.gridMm > 0 ? settings.gridMm : 1;
    const snapped = { x: Math.round(origin.x / grid) * grid, y: Math.round(origin.y / grid) * grid };
    return { placement: placementForBox(c, snapped, object.placement.rotationDeg, ctx.doc.ceilingHeightMm), guides: [], wallId: null };
  }

  const box = objectBox(object);
  const r = snapFootprint(
    ctx,
    layout,
    { id: object.id, width: size.width, depth: size.depth, height: size.height, elevationMm: box?.bottomMm ?? object.placement.elevationMm, rotationDeg: object.placement.rotationDeg, alignWallTops: false },
    desiredCenter,
    settings,
  );
  // Floor objects stand on the floor; wall and niche objects keep their height.
  const elevationMm = c.mounting === "floor" ? 0 : object.placement.elevationMm;
  return { placement: placementForBox(c, r.origin, r.rotationDeg, elevationMm), guides: r.guides, wallId: r.wallId };
}

/** True when the cabinet is a base cabinet below a countertop surface at `surfaceMm`. */
export function isBelowSurface(cabinet: PlacedCabinet, surfaceMm: number): boolean {
  return categoryOf(cabinet.config) !== "wall" && cabinetBox(cabinet).topMm <= surfaceMm + TOLERANCE_MM;
}
