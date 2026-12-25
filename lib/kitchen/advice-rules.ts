import { boxesOverlap, validateLayout, type RoomContext } from "@/features/furniture/layout/collision";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { boxCenter, cabinetBox, categoryOf, frame } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlanBox } from "@/features/furniture/layout/types";
import { getCatalogObject } from "@/features/furniture/objects/catalog";
import { add, distance, scale } from "@/features/rooms/calculations/geometry";
import { WIDTH_STEP_MM } from "@/lib/templates/types";

import { widthLimits } from "./arrange";
import type { KitchenEdit } from "./edit";
import { WALKWAY_MM } from "./fit-island";
import { HOB_SIDE_MM, waterPoints } from "./fit-run";
import { EXTRACTOR_HOB, hostedAppliances } from "./fittings";
import { ADVICE_LABELS as L } from "./labels";
import { wallLetter } from "./room-shapes";
import { pointAt } from "./run-frame";
import { gapsOf, isTallKind, kitchenRuns, reachAt, TOUCH_MM, unitEnd, type Gap, type KitchenRun, type Unit } from "./units";
import { FILLER_MIN_MM, GAP_TOLERANCE_MM } from "./widths";

/** The kitchen rules. Each one says what is good or wrong, and which changes could put it right. */

export type AdviceSeverity = "good" | "warning" | "idea";

export type Finding = {
  /** Rule and place; the same problem keeps its id. */
  id: string;
  severity: AdviceSeverity;
  message: string;
  itemIds: string[];
  /** Changes to try, best first; each one is a list of steps. */
  tries: KitchenEdit[][];
};

/** Water pipes longer than this need work in the wall. */
const WATER_MAX_MM = 1500;
const DOOR_CLEAR_MM = 900;
/** Filler strips wider than this are wasted space. */
const FILLER_MAX_MM = 150;
/** A longer empty stretch at the end of a row is free wall, not a gap. */
const END_GAP_MAX_MM = 900;

type View = { ctx: RoomContext; layout: LayoutDocument; runs: KitchenRun[] };

const finding = (id: string, severity: AdviceSeverity, message: string, itemIds: string[], tries: KitchenEdit[][] = []): Finding => ({ id, severity, message, itemIds, tries });
const touching = (a: Unit, b: Unit) => Math.abs(unitEnd(a) - b.s) <= TOUCH_MM || Math.abs(unitEnd(b) - a.s) <= TOUCH_MM;

/** The unit moved to every other place in its row, nearest places first. */
const movesOf = (run: KitchenRun, id: string): KitchenEdit[][] => {
  const at = run.units.findIndex((u) => u.id === id);
  return run.units
    .map((_, i) => i)
    .filter((i) => i !== at)
    .sort((a, b) => Math.abs(a - at) - Math.abs(b - at))
    .map((toIndex) => [{ type: "move", id, toIndex }]);
};

const baseUnits = (v: View) => v.runs.filter((r) => r.level === "base").flatMap((run) => run.units.map((unit) => ({ run, unit })));

function dishwasher(v: View): Finding[] {
  const units = baseUnits(v);
  const sinks = units.filter((x) => x.unit.kind === "sink");
  const machine = units.find((x) => x.unit.kind === "dishwasher");
  if (!machine || sinks.length === 0) return [];
  if (sinks.some((s) => s.run === machine.run && touching(s.unit, machine.unit))) return [finding("dishwasher", "good", L.dishwasherGood, [machine.unit.id])];
  const { run, unit: sink } = sinks[0];
  const tries: KitchenEdit[][] = run === machine.run ? movesOf(run, machine.unit.id) : [];
  for (const s of [unitEnd(sink), sink.s]) tries.push([{ type: "remove", id: machine.unit.id }, { type: "insert", runKey: run.key, s, widthMm: 600, kind: "dishwasher" }]);
  return [finding("dishwasher", "warning", L.dishwasherFar, [machine.unit.id, sink.id], tries)];
}

type Side = { freeMm: number; stop: "wall" | "tall" | "end" };

/** Worktop next to the hob on one side, and what ends it. */
function beside(v: View, run: KitchenRun, index: number, step: -1 | 1): Side {
  const hob = run.units[index];
  let freeMm = 0;
  let edge = step > 0 ? unitEnd(hob) : hob.s;
  for (let i = index + step; i >= 0 && i < run.units.length; i += step) {
    const u = run.units[i];
    if (Math.abs((step > 0 ? u.s : unitEnd(u)) - edge) > TOUCH_MM) break;
    if (isTallKind(u.kind)) return { freeMm, stop: "tall" };
    freeMm += u.widthMm;
    edge = step > 0 ? unitEnd(u) : u.s;
  }
  const reach = reachAt(v.ctx, v.layout, run, hob.s + hob.widthMm / 2);
  if (!reach || run.frame.wallId === null) return { freeMm, stop: "end" };
  const toBound = step > 0 ? reach.to - edge : edge - reach.from;
  const joined = step > 0 ? reach.joinEnd : reach.joinStart;
  // The worktop goes on around the corner.
  if (joined && toBound <= TOUCH_MM) return { freeMm: freeMm + HOB_SIDE_MM, stop: "end" };
  const atWall = step > 0 ? reach.to >= run.frame.lengthMm - 1 : reach.from <= 1;
  return { freeMm, stop: atWall && toBound < HOB_SIDE_MM ? "wall" : "end" };
}

function hob(v: View): Finding[] {
  const hosted = hostedAppliances(v.layout);
  const found = baseUnits(v).filter((x) => x.unit.kind === "hob" || hosted.get(x.unit.id)?.includes(EXTRACTOR_HOB));
  return found.map(({ run, unit }) => {
    const index = run.units.indexOf(unit);
    const sides = ([-1, 1] as const).map((step) => ({ step, ...beside(v, run, index, step) }));
    const bad = sides.filter((s) => s.freeMm < HOB_SIDE_MM);
    if (bad.length === 0) return finding(`hob:${unit.id}`, "good", L.hobGood, [unit.id]);
    const stop = (["tall", "wall", "end"] as const).find((s) => bad.some((b) => b.stop === s))!;
    const inserts = bad.map((b): KitchenEdit[] => [{ type: "insert", runKey: run.key, s: b.step > 0 ? unitEnd(unit) : unit.s, widthMm: 300, kind: "drawer" }]);
    return finding(`hob:${unit.id}`, "warning", { tall: L.hobTall, wall: L.hobWall, end: L.hobEnd }[stop], [unit.id], [...movesOf(run, unit.id), ...inserts]);
  });
}

function fridge(v: View): Finding[] {
  return baseUnits(v).flatMap(({ run, unit }) => {
    if (unit.kind !== "fridge") return [];
    const oven = run.units.find((u) => (u.kind === "oven" || u.kind === "hob") && touching(u, unit));
    return oven ? [finding(`fridge:${unit.id}`, "warning", L.fridgeOven, [unit.id, oven.id], [...movesOf(run, oven.id), ...movesOf(run, unit.id)])] : [];
  });
}

function water(v: View): Finding[] {
  const points = waterPoints(v.ctx);
  if (points.length === 0) return [];
  return baseUnits(v).flatMap(({ run, unit }) => {
    if (unit.kind !== "sink") return [];
    const at = pointAt(run.frame, unit.s + unit.widthMm / 2);
    const mm = Math.min(...points.map((p) => distance(p, at)));
    if (mm <= WATER_MAX_MM) return [];
    const machine = run.units.find((u) => u.kind === "dishwasher" && touching(u, unit));
    const tries = movesOf(run, unit.id);
    const pairs = machine ? tries.flatMap((t) => movesOf(run, machine.id).map((m) => [...t, ...m])) : [];
    return [finding(`water:${unit.id}`, "warning", L.sinkWater(mm), [unit.id], [...tries, ...pairs])];
  });
}

function doors(v: View): Finding[] {
  const boxes = v.layout.cabinets.filter((c) => categoryOf(c.config) !== "wall").map((c) => ({ id: c.id, width: c.config.width, box: cabinetBox(c) }));
  return v.ctx.keepClear.flatMap((k) => {
    const opening = v.ctx.doc.openings.find((o) => o.id === k.id && o.type !== "window");
    if (!opening) return [];
    const zone: PlanBox = { ...k.box, depthMm: Math.max(DOOR_CLEAR_MM, k.box.depthMm) };
    const near = boxes.filter((b) => boxesOverlap(b.box, zone));
    if (near.length === 0) return [];
    const narrower = near.flatMap((b) => [100, 200, 300].map((d): KitchenEdit[] => [{ type: "resize", id: b.id, widthMm: b.width - d }]));
    return [finding(`door:${k.id}`, "warning", L.doorClear, near.map((b) => b.id), [...narrower, ...near.map((b): KitchenEdit[] => [{ type: "remove", id: b.id }])])];
  });
}

/** Free way in front of a box, measured to the next piece of furniture that faces it. */
function walkways(v: View): Finding[] {
  const boxes = [
    ...v.layout.cabinets.filter((c) => categoryOf(c.config) !== "wall").map((c) => ({ id: c.id, box: cabinetBox(c) })),
    ...objectsOf(v.layout).flatMap((o) => {
      const box = getCatalogObject(o.catalogId)?.mounting === "built-in-niche" ? objectBox(o) : null;
      return box && box.bottomMm < 100 ? [{ id: o.id, box }] : [];
    }),
  ];
  let tight: { mm: number; ids: string[] } | null = null;
  for (const a of boxes) {
    const { v: ahead } = frame(a.box.rotationDeg);
    for (const b of boxes) {
      const facing = frame(b.box.rotationDeg).v;
      if (a === b || facing.x * ahead.x + facing.y * ahead.y > -0.9) continue;
      const mm = Math.round((boxCenter(b.box).x - boxCenter(a.box).x) * ahead.x + (boxCenter(b.box).y - boxCenter(a.box).y) * ahead.y - (a.box.depthMm + b.box.depthMm) / 2);
      if (mm < 0 || mm >= WALKWAY_MM || (tight && tight.mm <= mm)) continue;
      const between: PlanBox = { ...a.box, origin: add(a.box.origin, scale(ahead, a.box.depthMm)), depthMm: mm + 10, bottomMm: 0, topMm: 800 };
      if (boxesOverlap(between, { ...b.box, bottomMm: 0, topMm: 800 })) tight = { mm, ids: [a.id, b.id] };
    }
  }
  return tight ? [finding("walkway", "warning", L.walkway(tight.mm), tight.ids)] : [];
}

const steps = (mm: number) => Math.floor(mm / WIDTH_STEP_MM) * WIDTH_STEP_MM;

function gapTries(v: View, gap: Gap): KitchenEdit[][] {
  const mm = gap.to - gap.from;
  const neighbours = [gap.left, gap.right].filter((u): u is Unit => u !== null);
  const resize = (u: Unit, by: number): KitchenEdit[][] => {
    const [min, max] = widthLimits(u.kind);
    const widthMm = Math.min(max, steps(u.widthMm + by));
    return widthMm >= min && widthMm !== u.widthMm ? [[{ type: "resize", id: u.id, widthMm }]] : [];
  };
  if (mm < FILLER_MIN_MM) return neighbours.flatMap((u) => resize(u, -WIDTH_STEP_MM));
  const fill: KitchenEdit[][] = mm >= 300 ? [[{ type: "insert", runKey: gap.run.key, s: gap.from, widthMm: Math.min(900, steps(mm)), kind: "door" }]] : [];
  return [...fill, ...neighbours.flatMap((u) => resize(u, mm))];
}

function gaps(v: View): Finding[] {
  return v.runs.flatMap((run) => {
    if (run.level !== "base" || !run.frame.wallId) return [];
    const wall = wallLetter(v.ctx.doc.walls, run.frame.wallId);
    return gapsOf(v.ctx, v.layout, run).flatMap((gap) => {
      const mm = Math.round(gap.to - gap.from);
      const inside = gap.left !== null && gap.right !== null;
      if (mm <= GAP_TOLERANCE_MM || (gap.open && !inside)) return [];
      if (!inside && ((mm >= FILLER_MIN_MM && mm < FILLER_MAX_MM) || mm > END_GAP_MAX_MM)) return [];
      const ids = [gap.left?.id, gap.right?.id].filter((id): id is string => Boolean(id));
      const small = mm < FILLER_MIN_MM;
      return [finding(`gap:${run.key}:${inside ? ids[0] : gap.left ? "end" : "start"}`, inside || small ? "warning" : "idea", small ? L.gapSmall(mm, wall) : L.gap(mm, wall), ids, gapTries(v, gap))];
    });
  });
}

function placement(v: View): Finding[] {
  const issue = validateLayout(v.ctx, v.layout)[0];
  return issue ? [finding("placement", "warning", L.problem, [issue.itemId], [[{ type: "remove", id: issue.itemId }]])] : [];
}

const RULES = [placement, dishwasher, hob, fridge, water, doors, walkways, gaps];

export function findings(ctx: RoomContext, layout: LayoutDocument): Finding[] {
  const view: View = { ctx, layout, runs: kitchenRuns(ctx, layout) };
  return RULES.flatMap((rule) => rule(view));
}
