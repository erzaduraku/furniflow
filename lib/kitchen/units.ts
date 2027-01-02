import { isFiller, isFloatingShelf, isLCorner, isPanel } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { underWorktopObjects } from "@/features/furniture/layout/countertops";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { cabinetBox, categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet, PlanBox } from "@/features/furniture/layout/types";
import { getCatalogObject } from "@/features/furniture/objects/catalog";

import { BASE_DEPTH_MM, CORNER_OFFSET_MM, kindOf, UPPER_CORNER_OFFSET_MM, UPPER_DEPTH_MM, WORKTOP_THICKNESS_MM, type CabinetKind } from "./cabinets";
import { componentOf, widthsOf, type HighRow } from "./components";
import { DISHWASHER_WIDTH_MM } from "./fittings";
import { alongOf, blockedIntervals, boxInterval, freeFrame, freeSegments, inwardOf, sameDirection, wallRunFrame, type Interval, type RunFrame } from "./run-frame";
import { cabinetsOn } from "./uppers";

/** The kitchen as rows of units: what stands next to what on each wall (and on the island), left → right from the front. */

export type UnitKind = CabinetKind | "dishwasher" | "upper";
export type Unit = {
  id: string;
  kind: UnitKind;
  s: number;
  widthMm: number;
  /** The only widths it is made in, when it comes from the library. */
  widths?: readonly number[];
  /** An upper cabinet in the corner: it stays there, like one of kind `corner`. */
  corner?: true;
};
/** `second`: on top of the upper row; `over`: deep cabinets above a fridge. Both are rows of their own. */
export type RunLevel = "base" | "upper" | HighRow;
export type KitchenRun = {
  key: string;
  level: RunLevel;
  frame: RunFrame;
  units: Unit[];
  /** Heights a cabinet needs that is not in the row yet. */
  span?: { bottomMm: number; topMm: number };
};

/** Free length around a unit. `joinStart`/`joinEnd`: other cabinets stand right there, so the row must stay against them. */
export type Reach = { from: number; to: number; joinStart: boolean; joinEnd: boolean };

/** A fridge or another machine that stands on its own between the cabinets. */
const isFreeMachine = (o: { catalogId: string }) => {
  const entry = getCatalogObject(o.catalogId);
  return entry?.category === "appliance" && entry.mounting === "floor";
};

/** Units closer than this touch each other. */
export const TOUCH_MM = 3;
const ISLAND_ROOM_MM = 600;
/** Depth a base run needs: cabinet plus the worktop's front overhang. */
const RUN_DEPTH_MM = BASE_DEPTH_MM + 20;

export const unitEnd = (u: Unit) => u.s + u.widthMm;
export const isCornerUnit = (u: Pick<Unit, "kind" | "corner">) => u.kind === "corner" || u.corner === true;
export const isTallKind = (kind: UnitKind) => kind === "fridge" || kind === "oven" || kind === "tall";

export const isFillerItem = (c: PlacedCabinet) => isFiller(c.config);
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
    cabinets.map((c) => {
      // One that is not from the library stays as wide as it is: both walls follow its width.
      const widths = widthsOf(c.config) ?? (isLCorner(c.config) ? [c.config.width] : null);
      return { id: c.id, kind: kindOf(c.config) as UnitKind, s: Math.round(alongOf(f, { x: c.placement.xMm, y: c.placement.yMm })), widthMm: c.config.width, ...(widths ? { widths } : {}), ...(c.config.type === "wall_corner" ? { corner: true as const } : {}) };
    });

  for (const wall of ctx.frames) {
    const f = wallRunFrame(wall);
    const cabinets = cabinetsOn(layout, f).filter((c) => {
      const s = alongOf(f, { x: c.placement.xMm, y: c.placement.yMm });
      return s >= -TOUCH_MM && s < f.lengthMm;
    });
    for (const c of cabinets) onWall.add(c.id);
    const base = unitsOf(cabinets.filter((c) => categoryOf(c.config) !== "wall"), f);
    if (base.length) out.push({ key: `${f.wallId}:base`, level: "base", frame: f, units: [...base, ...dishwasherUnits(layout, f)].sort(byPosition) });
    for (const level of ["upper", "second", "over"] as const) {
      const hanging = unitsOf(cabinets.filter((c) => categoryOf(c.config) === "wall" && (componentOf(c.config)?.row ?? "upper") === level), f);
      if (hanging.length) out.push({ key: `${f.wallId}:${level}`, level, frame: f, units: hanging.sort(byPosition) });
    }
  }

  const free = layout.cabinets.filter((c) => !onWall.has(c.id) && !isFillerItem(c) && categoryOf(c.config) !== "wall");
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

type Neighbour = { interval: Interval; kind: "corner" | "cabinet" | "stop"; turned: boolean; offsetMm: number };

/** What stands in the way of a run: openings and obstacles, then cabinets and appliances of other runs. */
function surroundings(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun): { fixed: Interval[]; others: Neighbour[] } {
  const own = new Set(run.units.map((u) => u.id));
  const f = run.frame;
  const boxes = layout.cabinets.filter((c) => own.has(c.id)).map(cabinetBox);
  const { span } = run;
  const bottom = run.level === "base" ? 0 : Math.min(...boxes.map((b) => b.bottomMm), ...(span ? [span.bottomMm] : []));
  const lowest = layout.cabinets.filter((c) => categoryOf(c.config) === "base").map((c) => cabinetBox(c).topMm);
  const top = Math.max(...(span ? [span.topMm] : []), ...(run.level === "base" ? [Math.max(...(lowest.length ? lowest : [880])) + WORKTOP_THICKNESS_MM] : boxes.map((b) => b.topMm)));
  const depth = run.level === "base" ? RUN_DEPTH_MM : run.level === "over" ? BASE_DEPTH_MM : UPPER_DEPTH_MM;
  const offset = run.level === "base" ? CORNER_OFFSET_MM : UPPER_CORNER_OFFSET_MM;
  const at = (box: PlanBox, kind: Neighbour["kind"], offsetMm = offset): Neighbour[] => {
    const interval = boxInterval(f, box, depth, bottom, top);
    return interval ? [{ interval, kind, turned: !sameDirection(box.rotationDeg, f.rotationDeg), offsetMm }] : [];
  };
  return {
    fixed: blockedIntervals(ctx, f, depth, bottom, top),
    others: [
      ...layout.cabinets
        .filter((c) => !own.has(c.id) && !isFillerItem(c))
        // A corner cabinet says itself how far it is covered, so runs of older designs stay where they are.
        .flatMap((c) => at(cabinetBox(c), sameDirection(c.placement.rotationDeg, f.rotationDeg) ? "cabinet" : "corner", c.config.blindCorner?.width)),
      ...objectsOf(layout).filter((o) => run.level !== "base" || isFreeMachine(o)).flatMap((o) => {
        const box = objectBox(o);
        return box ? at(box, "stop") : [];
      }),
    ],
  };
}

function obstacles(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun): { fixed: Interval[]; cabinets: Interval[] } {
  const { fixed, others } = surroundings(ctx, layout, run);
  return { fixed, cabinets: others.map((o) => (o.turned ? widened(o.interval, run.frame, o.offsetMm) : o.interval)) };
}

/** Corner cabinets of both levels: they stay in their corner. */
export const cornersOf = (layout: LayoutDocument): ReadonlySet<string> => new Set(layout.cabinets.filter((c) => c.config.blindCorner || kindOf(c.config) === "corner").map((c) => c.id));

/** Stretches a row cannot use: doors, windows, obstacles, other rows, and for upper cabinets the hood. */
export function blockedOn(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun): Interval[] {
  if (run.frame.wallId === null) return [];
  const { fixed, cabinets } = obstacles(ctx, layout, run);
  return [...fixed, ...cabinets];
}

export function reachAt(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun, at: number): Reach | null {
  if (run.frame.wallId === null) return { from: -ISLAND_ROOM_MM, to: run.frame.lengthMm + ISLAND_ROOM_MM, joinStart: false, joinEnd: false };
  const { fixed, cabinets } = obstacles(ctx, layout, run);
  const segment = freeSegments(0, run.frame.lengthMm, [...fixed, ...cabinets]).find(([a, b]) => at > a - 1 && at < b + 1);
  if (!segment) return null;
  const [from, to] = segment;
  return { from, to, joinStart: cabinets.some((c) => Math.abs(c[1] - from) <= 1), joinEnd: cabinets.some((c) => Math.abs(c[0] - to) <= 1) };
}

/** What an empty stretch ends at: a unit of the row, the wall, the fronts of the next row, a tall or other cabinet, or a door, obstacle or appliance. */
export type GapEnd = "unit" | "wall" | "corner" | "cabinet" | "stop";

export type Gap = {
  run: KitchenRun;
  from: number;
  to: number;
  left: Unit | null;
  right: Unit | null;
  start: GapEnd;
  end: GapEnd;
  /** It runs up to a door, a fixed obstacle or an appliance, where nothing has to be filled. */
  open: boolean;
  /** The filler that closes it. */
  filler: PlacedCabinet | null;
};

/** Beside a floating shelf the wall stays visible. */
export const isShelfUnit = (layout: LayoutDocument, unit: Unit | null) => layout.cabinets.some((c) => c.id === unit?.id && isFloatingShelf(c.config));

export const gapWidth = (g: Gap) => Math.round(g.to - g.from);
/** Its filler still has the width of the gap; after a change of the walls it may not. */
export const isClosed = (g: Gap) => g.filler !== null && Math.abs(g.filler.config.width - gapWidth(g)) < TOUCH_MM;

function fillersOn(layout: LayoutDocument, run: KitchenRun): { at: number; filler: PlacedCabinet }[] {
  const f = run.frame;
  return layout.cabinets.flatMap((c) => {
    const p = { x: c.placement.xMm, y: c.placement.yMm };
    const here = isFillerItem(c) && !isPanel(c.config) && (categoryOf(c.config) === "wall") === (run.level === "upper") && sameDirection(c.placement.rotationDeg, f.rotationDeg) && Math.abs(inwardOf(f, p)) < 60;
    return here ? [{ at: alongOf(f, p) + c.config.width / 2, filler: c }] : [];
  });
}

/** End panels and dishwasher fronts of a row, each at its left edge. */
export function panelsOn(layout: LayoutDocument, run: KitchenRun): { s: number; panel: PlacedCabinet }[] {
  const f = run.frame;
  return layout.cabinets.flatMap((c) => {
    const p = { x: c.placement.xMm, y: c.placement.yMm };
    if (!isPanel(c.config) || (categoryOf(c.config) === "wall") !== (run.level === "upper") || (run.level !== "upper" && run.level !== "base")) return [];
    if (!sameDirection(c.placement.rotationDeg, f.rotationDeg) || Math.abs(inwardOf(f, p)) >= 60) return [];
    const s = Math.round(alongOf(f, p));
    // Two islands may stand on one line: the panel belongs to the row it touches.
    return run.units.some((u) => s >= u.s - c.config.width - TOUCH_MM && s <= unitEnd(u) + TOUCH_MM) ? [{ s, panel: c }] : [];
  });
}

/** Empty stretches next to at least one unit, up to where the wall, a door or another cabinet begins, filled or not. */
export function gapsOf(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun): Gap[] {
  if (run.frame.wallId === null || (run.level !== "base" && run.level !== "upper")) return [];
  const { fixed, others } = surroundings(ctx, layout, run);
  const things: Pick<Neighbour, "interval" | "kind">[] = [...fixed.map((interval) => ({ interval, kind: "stop" as const })), ...others];
  const fillers = fillersOn(layout, run);
  // Behind the covered side of a corner cabinet stands the next row: nobody sees that gap.
  const covered = (unit: Unit | null, side: "left" | "right") => {
    const config = unit && layout.cabinets.find((c) => c.id === unit.id)?.config;
    return Boolean(config && config.type.endsWith("_corner") && config.blindCorner?.side === side);
  };
  const endAt = (at: number, side: 0 | 1, unit: Unit | null): GapEnd =>
    unit ? "unit" : (["stop", "cabinet", "corner"] as const).find((kind) => things.some((t) => t.kind === kind && Math.abs(t.interval[side] - at) <= 1)) ?? "wall";
  return freeSegments(0, run.frame.lengthMm, [...things.map((t) => t.interval), ...run.units.map((u): Interval => [u.s, unitEnd(u)])]).flatMap(([from, to]) => {
    const left = run.units.find((u) => Math.abs(unitEnd(u) - from) <= TOUCH_MM) ?? null;
    const right = run.units.find((u) => Math.abs(u.s - to) <= TOUCH_MM) ?? null;
    if (!left && !right) return [];
    const [start, end] = [endAt(from, 1, left), endAt(to, 0, right)];
    if ((start === "wall" && covered(right, "left")) || (end === "wall" && covered(left, "right"))) return [];
    return [{ run, from, to, left, right, start, end, open: start === "stop" || end === "stop" || [left, right].some((u) => isShelfUnit(layout, u)), filler: fillers.find((x) => x.at > from && x.at < to)?.filler ?? null }];
  });
}
