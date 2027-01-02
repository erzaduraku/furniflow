import { CABINET_DEFINITIONS, generateCabinet, isLCorner, type CabinetCategory, type CabinetConfig, type CabinetResult, type RoomMaterialDefaults } from "@/engines/cabinet";
import { add, normalizeDegrees, scale } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

import type { Countertop, PlacedCabinet, Placement, PlanBox } from "./types";

/** Mounting height of a new wall cabinet's bottom (typical kitchen: 1400 mm + 720 mm carcass ≈ 2120 mm top). */
export const DEFAULT_WALL_ELEVATION_MM = 1400;

export const defaultElevation = (category: CabinetCategory) => (category === "wall" ? DEFAULT_WALL_ELEVATION_MM : 0);

const NO_ROOM: RoomMaterialDefaults = {};
const results = new WeakMap<CabinetConfig, WeakMap<RoomMaterialDefaults, CabinetResult>>();

/**
 * Engine result per configuration object (and room defaults object, which only changes part materials). Edits
 * replace these objects (immutable updates), so an unchanged cabinet is never regenerated, and a changed one always is.
 */
export function generateCached(config: CabinetConfig, room?: RoomMaterialDefaults | null): CabinetResult {
  const key = room ?? NO_ROOM;
  let byRoom = results.get(config);
  if (!byRoom) {
    byRoom = new WeakMap();
    results.set(config, byRoom);
  }
  let result = byRoom.get(key);
  if (!result) {
    result = generateCabinet(config, { room: room ?? null });
    byRoom.set(key, result);
  }
  return result;
}

/** Plan unit vectors of a rotation: `u` = cabinet width direction, `v` = back → front. */
export function frame(rotationDeg: number): { u: Point; v: Point } {
  const rad = (rotationDeg * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) };
  return { u, v: { x: -u.y, y: u.x } };
}

/** Cabinet-space (x along width, z back → front) → plan point. */
export function localToPlan(placement: Pick<Placement, "xMm" | "yMm" | "rotationDeg">, x: number, z: number): Point {
  const { u, v } = frame(placement.rotationDeg);
  return add({ x: placement.xMm, y: placement.yMm }, add(scale(u, x), scale(v, z)));
}

export function boxCorners(box: Pick<PlanBox, "origin" | "rotationDeg" | "widthMm" | "depthMm">): Point[] {
  const p = { xMm: box.origin.x, yMm: box.origin.y, rotationDeg: box.rotationDeg };
  return [localToPlan(p, 0, 0), localToPlan(p, box.widthMm, 0), localToPlan(p, box.widthMm, box.depthMm), localToPlan(p, 0, box.depthMm)];
}

export const boxCenter = (box: Pick<PlanBox, "origin" | "rotationDeg" | "widthMm" | "depthMm">): Point =>
  localToPlan({ xMm: box.origin.x, yMm: box.origin.y, rotationDeg: box.rotationDeg }, box.widthMm / 2, box.depthMm / 2);

/** External envelope (fronts and base included) from the engine; the configured size if the configuration is invalid. */
export function cabinetExtents(config: CabinetConfig): { width: number; height: number; depth: number } {
  const result = generateCached(config);
  return result.ok ? result.cabinet.dimensions.external : { width: config.width, height: config.height, depth: config.depth };
}

export function cabinetBox(cabinet: Pick<PlacedCabinet, "config" | "placement">): PlanBox {
  const { width, height, depth } = cabinetExtents(cabinet.config);
  const { xMm, yMm, elevationMm, rotationDeg } = cabinet.placement;
  return { origin: { x: xMm, y: yMm }, rotationDeg, widthMm: width, depthMm: depth, bottomMm: elevationMm, topMm: elevationMm + height };
}

/** What stands in the cabinet's own row: an L-shaped corner without its second arm. */
export function rowBox(cabinet: Pick<PlacedCabinet, "config" | "placement">): PlanBox {
  const box = cabinetBox(cabinet);
  return isLCorner(cabinet.config) ? { ...box, depthMm: cabinet.config.depth + cabinet.config.frontThickness } : box;
}

/** The second arm of an L-shaped corner as it stands in the row of the other wall, from `fromMm` in front of the first wall. */
export function secondArmBox(cabinet: Pick<PlacedCabinet, "config" | "placement">, fromMm: number): PlanBox {
  const box = rowBox(cabinet);
  const { width } = cabinet.config;
  const right = cabinet.config.blindCorner?.side === "right";
  return {
    ...box,
    origin: right ? localToPlan(cabinet.placement, width, fromMm) : localToPlan(cabinet.placement, 0, width),
    rotationDeg: (box.rotationDeg + (right ? 90 : 270)) % 360,
    widthMm: width - fromMm,
  };
}

/** Outline of a cabinet in the plan. */
export function cabinetOutline(cabinet: Pick<PlacedCabinet, "config" | "placement">): Point[] {
  if (!isLCorner(cabinet.config)) return boxCorners(cabinetBox(cabinet));
  const { width: w } = cabinet.config;
  const d = cabinet.config.depth + cabinet.config.frontThickness;
  const mirrored = cabinet.config.blindCorner?.side === "right";
  return [[0, 0], [w, 0], [w, d], [d, d], [d, w], [0, w]].map(([x, z]) => localToPlan(cabinet.placement, mirrored ? w - x : x, z));
}

/** Slab outline including overhang. */
export function countertopBox(top: Countertop): PlanBox {
  const { overhang: o, placement: p } = top;
  const origin = localToPlan(p, -o.left, -o.back);
  return {
    origin,
    rotationDeg: p.rotationDeg,
    widthMm: o.left + top.lengthMm + o.right,
    depthMm: o.back + top.depthMm + o.front,
    bottomMm: p.elevationMm,
    topMm: p.elevationMm + top.thicknessMm,
  };
}

/** Stored values: whole millimeters, rotation in [0, 360) with three decimals. */
export function roundPlacement(p: Placement): Placement {
  const rotationDeg = Math.round(normalizeDegrees(p.rotationDeg) * 1000) / 1000;
  return { xMm: Math.round(p.xMm), yMm: Math.round(p.yMm), elevationMm: Math.round(p.elevationMm), rotationDeg: rotationDeg >= 360 ? 0 : rotationDeg };
}

/** Origin that puts the footprint's centre at `center` for the given rotation. */
export function originForCenter(center: Point, widthMm: number, depthMm: number, rotationDeg: number): Point {
  const { u, v } = frame(rotationDeg);
  return add(center, add(scale(u, -widthMm / 2), scale(v, -depthMm / 2)));
}

/** Rotates a cabinet about its footprint centre (what users expect from "rotate"). */
export function rotateCabinet(cabinet: PlacedCabinet, deltaDeg: number): Placement {
  const box = cabinetBox(cabinet);
  const center = boxCenter(box);
  const rotationDeg = normalizeDegrees(cabinet.placement.rotationDeg + deltaDeg);
  const origin = originForCenter(center, box.widthMm, box.depthMm, rotationDeg);
  return roundPlacement({ ...cabinet.placement, xMm: origin.x, yMm: origin.y, rotationDeg });
}

export const categoryOf = (config: CabinetConfig) => CABINET_DEFINITIONS[config.type].category;
