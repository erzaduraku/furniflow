import type { RoomContext } from "@/features/furniture/layout/collision";
import { underWorktopObjects } from "@/features/furniture/layout/countertops";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { cabinetBox, categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlanBox } from "@/features/furniture/layout/types";

import { BASE_DEPTH_MM, CORNER_OFFSET_MM, kindOf, UPPER_CORNER_OFFSET_MM, UPPER_DEPTH_MM, WORKTOP_THICKNESS_MM, type CabinetKind } from "./cabinets";
import { DISHWASHER_WIDTH_MM } from "./fittings";
import { alongOf, blockedIntervals, boxInterval, freeFrame, freeSegments, inwardOf, sameDirection, wallRunFrame, type Interval, type RunFrame } from "./run-frame";
import { cabinetsOn } from "./uppers";

/** The kitchen as rows of units: what stands next to what on each wall (and on the island), left → right from the front. */

export type UnitKind = CabinetKind | "dishwasher" | "upper";
export type Unit = { id: string; kind: UnitKind; s: number; widthMm: number };
export type RunLevel = "base" | "upper";
export type KitchenRun = { key: string; level: RunLevel; frame: RunFrame; units: Unit[] };

/** Free length around a unit. `joinStart`/`joinEnd`: other cabinets stand right there, so the row must stay against them. */
export type Reach = { from: number; to: number; joinStart: boolean; joinEnd: boolean };

/** Units closer than this touch each other. */
export const TOUCH_MM = 3;
const ISLAND_ROOM_MM = 600;
/** Depth a base run needs: cabinet plus the worktop's front overhang. */
const RUN_DEPTH_MM = BASE_DEPTH_MM + 20;

export const unitEnd = (u: Unit) => u.s + u.widthMm;
export const isTallKind = (kind: UnitKind) => kind === "fridge" || kind === "oven" || kind === "tall";

const byPosition = (a: Unit, b: Unit) => a.s - b.s;

function dishwasherUnits(layout: LayoutDocument, f: RunFrame): Unit[] {
  return underWorktopObjects(layout).flatMap((o) => {
    const box = objectBox(o);
    if (!box || !sameDirection(box.rotationDeg, f.rotationDeg) || Math.abs(inwardOf(f, box.origin)) >= 60) return [];
    return [{ id: o.id, kind: "dishwasher" as const, s: Math.round(alongOf(f, box.origin)), widthMm: DISHWASHER_WIDTH_MM }];
  });
}

export function kitchenRuns(ctx: RoomContext, layout: LayoutDocument): KitchenRun[] {
  const out: KitchenRun[] = [];
  const onWall = new Set<string>();
  const unitsOf = (cabinets: LayoutDocument["cabinets"], f: RunFrame): Unit[] =>
    cabinets.map((c) => ({ id: c.id, kind: kindOf(c.config), s: Math.round(alongOf(f, { x: c.placement.xMm, y: c.placement.yMm })), widthMm: c.config.width }));

  for (const wall of ctx.frames) {
    const f = wallRunFrame(wall);
    const cabinets = cabinetsOn(layout, f).filter((c) => {
      const s = alongOf(f, { x: c.placement.xMm, y: c.placement.yMm });
      return s >= -TOUCH_MM && s < f.lengthMm;
    });
    for (const c of cabinets) onWall.add(c.id);
    const base = unitsOf(cabinets.filter((c) => categoryOf(c.config) !== "wall"), f);
    if (base.length) out.push({ key: `${f.wallId}:base`, level: "base", frame: f, units: [...base, ...dishwasherUnits(layout, f)].sort(byPosition) });
    const uppers = unitsOf(cabinets.filter((c) => categoryOf(c.config) === "wall"), f);
    if (uppers.length) out.push({ key: `${f.wallId}:upper`, level: "upper", frame: f, units: uppers.sort(byPosition) });
  }

  const free = layout.cabinets.filter((c) => !onWall.has(c.id) && categoryOf(c.config) !== "wall");
  while (free.length) {
    const first = free[0];
    const probe = freeFrame({ x: first.placement.xMm, y: first.placement.yMm }, first.placement.rotationDeg, 0);
    const line = free.filter((c) => sameDirection(c.placement.rotationDeg, first.placement.rotationDeg) && Math.abs(inwardOf(probe, { x: c.placement.xMm, y: c.placement.yMm })) < 60);
    for (const c of line) free.splice(free.indexOf(c), 1);
    const start = line.reduce((a, b) => (alongOf(probe, { x: a.placement.xMm, y: a.placement.yMm }) <= alongOf(probe, { x: b.placement.xMm, y: b.placement.yMm }) ? a : b));
    const f = freeFrame({ x: start.placement.xMm, y: start.placement.yMm }, start.placement.rotationDeg, 0);
    const units = [...unitsOf(line, f), ...dishwasherUnits(layout, f)].sort(byPosition);
    f.lengthMm = Math.max(...units.map(unitEnd));
    out.push({ key: `island:${start.id}`, level: "base", frame: f, units });
  }
  return out;
}

export function findUnit(runs: readonly KitchenRun[], id: string): { run: KitchenRun; unit: Unit; index: number } | null {
  for (const run of runs) {
    const index = run.units.findIndex((u) => u.id === id);
    if (index >= 0) return { run, unit: run.units[index], index };
  }
  return null;
}

/** Room for the neighbouring run's fronts at an inside corner. */
function widened(i: Interval, f: RunFrame, offsetMm: number): Interval {
  return [i[1] >= f.lengthMm - 1 ? Math.min(i[0], f.lengthMm - offsetMm) : i[0], i[0] <= 1 ? Math.max(i[1], offsetMm) : i[1]];
}

/** What stands in the way of a run: openings and obstacles, then cabinets and appliances of other runs. */
function obstacles(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun): { fixed: Interval[]; cabinets: Interval[] } {
  const own = new Set(run.units.map((u) => u.id));
  const f = run.frame;
  const boxes = layout.cabinets.filter((c) => own.has(c.id)).map(cabinetBox);
  const bottom = run.level === "base" ? 0 : Math.min(...boxes.map((b) => b.bottomMm));
  const lowest = layout.cabinets.filter((c) => categoryOf(c.config) === "base").map((c) => cabinetBox(c).topMm);
  const top = run.level === "base" ? Math.max(...(lowest.length ? lowest : [880])) + WORKTOP_THICKNESS_MM : Math.max(...boxes.map((b) => b.topMm));
  const depth = run.level === "base" ? RUN_DEPTH_MM : UPPER_DEPTH_MM;
  const offset = run.level === "base" ? CORNER_OFFSET_MM : UPPER_CORNER_OFFSET_MM;
  const others: PlanBox[] = layout.cabinets.filter((c) => !own.has(c.id)).map(cabinetBox);
  if (run.level === "upper") others.push(...objectsOf(layout).flatMap((o) => objectBox(o) ?? []));
  return {
    fixed: blockedIntervals(ctx, f, depth, bottom, top),
    cabinets: others.flatMap((box) => {
      const i = boxInterval(f, box, depth, bottom, top);
      if (!i) return [];
      return [sameDirection(box.rotationDeg, f.rotationDeg) ? i : widened(i, f, offset)];
    }),
  };
}

export function reachAt(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun, at: number): Reach | null {
  if (run.frame.wallId === null) return { from: -ISLAND_ROOM_MM, to: run.frame.lengthMm + ISLAND_ROOM_MM, joinStart: false, joinEnd: false };
  const { fixed, cabinets } = obstacles(ctx, layout, run);
  const segment = freeSegments(0, run.frame.lengthMm, [...fixed, ...cabinets]).find(([a, b]) => at > a - 1 && at < b + 1);
  if (!segment) return null;
  const [from, to] = segment;
  return { from, to, joinStart: cabinets.some((c) => Math.abs(c[1] - from) <= 1), joinEnd: cabinets.some((c) => Math.abs(c[0] - to) <= 1) };
}

/** `open`: the empty stretch runs up to a door or a fixed obstacle, where nothing has to be filled. */
export type Gap = { run: KitchenRun; from: number; to: number; left: Unit | null; right: Unit | null; open: boolean };

/** Empty stretches next to at least one unit, up to where the wall, a door or another cabinet begins. */
export function gapsOf(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun): Gap[] {
  if (run.frame.wallId === null) return [];
  const { fixed, cabinets } = obstacles(ctx, layout, run);
  return freeSegments(0, run.frame.lengthMm, [...fixed, ...cabinets, ...run.units.map((u): Interval => [u.s, unitEnd(u)])]).flatMap(([from, to]) => {
    const left = run.units.find((u) => Math.abs(unitEnd(u) - from) <= TOUCH_MM) ?? null;
    const right = run.units.find((u) => Math.abs(u.s - to) <= TOUCH_MM) ?? null;
    const open = fixed.some((i) => Math.abs(i[1] - from) <= 1 || Math.abs(i[0] - to) <= 1);
    return left || right ? [{ run, from, to, left, right, open }] : [];
  });
}
