import type { RoomContext } from "@/features/furniture/layout/collision";
import { obstacleFootprint } from "@/features/rooms/calculations/obstacles";
import { distance } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";
import { mod, TALL_ROLES } from "@/lib/templates/modules";
import type { ModuleRole, TemplateModule } from "@/lib/templates/types";

import { BASE_DEPTH_MM, tallHeight, UPPER_ELEVATION_MM, WORKTOP_THICKNESS_MM } from "./cabinets";
import { blockedIntervals, freeSegments, intervalsOverlap, pointAt, type Interval, type RunFrame } from "./run-frame";
import type { FillerRules } from "./filler-rules";
import { chooseWidths } from "./widths";

/** Plans one straight run: which modules, in which order, how wide, and where they start. */

/** Free worktop wanted on each side of the hob. */
export const HOB_SIDE_MM = 300;
const WORKTOP_DEPTH_MM = BASE_DEPTH_MM + 20;
const MAX_ADDED = 4;
const COST = { moved: 40, dropped: 150, added: 80, hobSide: 800, hobSink: 150, hobTall: 600, hobWindow: 700, fridgeOven: 500, tallInside: 250, tallCorner: 700, dishwasherFar: 1000, waterFreeMm: 300 };

export type RunModule = TemplateModule & {
  /** Position in the template (main 0…, sides follow); added modules have none. */
  templateIndex: number | null;
  /** The same place, not renumbered when an L is mirrored: names the module in every fit. */
  home?: number;
};

export type RunItem = RunModule & { widthMm: number; s: number };

export type RunPlan = {
  frame: RunFrame;
  items: RunItem[];
  dropped: RunModule[];
  cost: number;
};

export type RunFailure = { frame: RunFrame; reason: "short" | "corner" | "tall"; needMm: number; haveMm: number };

export type RunRequest = {
  frame: RunFrame;
  modules: RunModule[];
  fromMm: number;
  toMm: number;
  /** The run must reach this end (a corner cabinet stands there or right next to it). */
  mustTouch: { start: boolean; end: boolean };
};

export type PlanContext = { ctx: RoomContext; baseHeightMm: number; water: Point[]; ignoreWater: boolean; fillers?: FillerRules };

export function waterPoints(ctx: RoomContext): Point[] {
  const services = ctx.doc.obstacles.filter((o) => o.type === "water_connection" || o.type === "drainage");
  const water = services.filter((o) => o.type === "water_connection");
  return (water.length ? water : services).map((o) => obstacleFootprint(o, ctx.doc.walls, ctx.orient).center);
}

const isTall = (m: TemplateModule) => TALL_ROLES.has(m.role);

/** The order in the template, and every order with the tall units at an end and the sink group and hob moved. */
function orders(modules: RunModule[]): RunModule[][] {
  const first = modules[0]?.role === "corner" ? [modules[0]] : [];
  const lastCorner = modules.length > 1 && modules[modules.length - 1].role === "corner" ? [modules[modules.length - 1]] : [];
  const inner = modules.slice(first.length, modules.length - lastCorner.length);
  const tall = inner.filter(isTall);
  const group = inner.filter((m) => m.role === "sink" || m.role === "dishwasher");
  const hob = inner.filter((m) => m.role === "hob");
  const rest = inner.filter((m) => !isTall(m) && !group.includes(m) && !hob.includes(m));
  const insert = (list: RunModule[], part: RunModule[]) =>
    part.length === 0 ? [list] : Array.from({ length: list.length + 1 }, (_, i) => [...list.slice(0, i), ...part, ...list.slice(i)]);
  const groups = group.length > 1 ? [group, [...group].reverse()] : [group];
  const middles = groups.flatMap((g) => insert(rest, g).flatMap((l) => insert(l, hob)));
  const split = first.length || lastCorner.length || tall.length < 2 ? [] : middles.flatMap((l) => [[tall[0], ...l, ...tall.slice(1)], [...tall.slice(1), ...l, tall[0]]]);
  const withTall = tall.length === 0 ? middles : middles.flatMap((l) => [...(first.length ? [] : [[...tall, ...l]]), ...(lastCorner.length ? [] : [[...l, ...[...tall].reverse()]])]);
  const all = [inner, ...withTall, ...split].map((l) => [...first, ...l, ...lastCorner]);
  const seen = new Set<string>();
  return all.filter((l) => {
    const key = l.map((m) => m.templateIndex ?? m.role).join(",");
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

function place(order: RunModule[], widths: Map<RunModule, number>, startMm: number): RunItem[] {
  let s = startMm;
  return order.map((m) => {
    const widthMm = widths.get(m)!;
    const item = { ...m, widthMm, s };
    s += widthMm;
    return item;
  });
}

const span = (i: RunItem): Interval => [i.s, i.s + i.widthMm];

/** Worktop from the hob to the end of the run or the next tall unit. */
function worktopBeside(items: RunItem[], index: number, step: -1 | 1): number {
  let sum = 0;
  for (let i = index + step; i >= 0 && i < items.length; i += step) {
    if (isTall(items[i])) return sum;
    sum += items[i].widthMm;
  }
  return sum;
}

function orderCost(p: PlanContext, frame: RunFrame, items: RunItem[], tallBlocked: Interval[], windowAt: Interval[], cornerNext: { start: boolean; end: boolean }): number {
  if (items.some((i) => isTall(i) && tallBlocked.some((b) => intervalsOverlap(span(i), b)))) return Infinity;
  let cost = 0;
  const template = items.filter((i) => i.templateIndex !== null).map((i) => i.templateIndex!);
  for (let a = 0; a < template.length; a++) for (let b = a + 1; b < template.length; b++) if (template[a] > template[b]) cost += COST.moved;

  const hob = items.findIndex((i) => i.role === "hob");
  if (hob >= 0) {
    const left = worktopBeside(items, hob, -1) + (cornerNext.start && !items.slice(0, hob).some(isTall) ? HOB_SIDE_MM : 0);
    const right = worktopBeside(items, hob, 1) + (cornerNext.end && !items.slice(hob).some(isTall) ? HOB_SIDE_MM : 0);
    if (left < HOB_SIDE_MM) cost += COST.hobSide;
    if (right < HOB_SIDE_MM) cost += COST.hobSide;
    for (const n of [items[hob - 1], items[hob + 1]]) {
      if (n?.role === "sink") cost += COST.hobSink;
      if (n && isTall(n)) cost += COST.hobTall;
    }
    if (windowAt.some((w) => intervalsOverlap(span(items[hob]), w))) cost += COST.hobWindow;
  }
  // Tall units belong at the ends: in the middle they cut the worktop in two.
  const low = items.flatMap((i, at) => (isTall(i) ? [] : [at]));
  cost += items.filter((i, at) => isTall(i) && low.length > 0 && at > low[0] && at < low[low.length - 1]).length * COST.tallInside;
  // Beside a corner they would leave its cabinet without a worktop next to it.
  cost += [cornerNext.start && items[0], cornerNext.end && items[items.length - 1]].filter((i) => i && isTall(i)).length * COST.tallCorner;
  const fridge = items.findIndex((i) => i.role === "fridge");
  if (fridge >= 0 && [items[fridge - 1], items[fridge + 1]].some((n) => n?.role === "oven" || n?.role === "hob")) cost += COST.fridgeOven;

  const sink = items.findIndex((i) => i.role === "sink");
  if (sink >= 0) {
    const dishwasher = items.findIndex((i) => i.role === "dishwasher");
    if (dishwasher >= 0 && Math.abs(dishwasher - sink) !== 1) cost += COST.dishwasherFar;
    if (!p.ignoreWater && p.water.length) {
      const at = pointAt(frame, items[sink].s + items[sink].widthMm / 2);
      const d = Math.min(...p.water.map((w) => distance(w, at)));
      cost += Math.max(0, d - COST.waterFreeMm) * 1.2;
    }
  }
  return cost;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** The module lists to try: as in the template, with optional modules left out, and with extra cabinets on a long wall. */
function variants(modules: RunModule[], freeMm: number): { modules: RunModule[]; dropped: RunModule[]; added: number }[] {
  const out = [{ modules, dropped: [] as RunModule[], added: 0 }];
  let current = modules;
  const dropped: RunModule[] = [];
  const priority: ModuleRole[] = ["door", "drawer", "dishwasher", "tall"];
  const optional = modules.filter((m) => m.optional).sort((a, b) => priority.indexOf(a.role) - priority.indexOf(b.role));
  for (const m of optional) {
    current = current.filter((x) => x !== m);
    dropped.push(m);
    out.push({ modules: current, dropped: [...dropped], added: 0 });
  }
  const extra: RunModule[] = [];
  let insertAt = modules.length;
  while (insertAt > 0 && (modules[insertAt - 1].role === "corner" || isTall(modules[insertAt - 1]))) insertAt--;
  while (extra.length < MAX_ADDED && freeMm - sum(modules.map((m) => m.preferredMm)) - extra.length * 600 >= 300) {
    extra.push({ ...mod(extra.length % 2 ? "drawer" : "door"), templateIndex: null });
    out.push({ modules: [...modules.slice(0, insertAt), ...extra, ...modules.slice(insertAt)], dropped: [], added: extra.length });
  }
  return out;
}

export function planRun(p: PlanContext, r: RunRequest): RunPlan | RunFailure {
  const { ctx } = p;
  const tallTop = tallHeight(ctx.doc.ceilingHeightMm);
  const blocked = blockedIntervals(ctx, r.frame, WORKTOP_DEPTH_MM, 0, p.baseHeightMm + WORKTOP_THICKNESS_MM);
  const tallBlocked = blockedIntervals(ctx, r.frame, BASE_DEPTH_MM, 0, tallTop);
  const windowAt = blockedIntervals(ctx, r.frame, 300, UPPER_ELEVATION_MM, UPPER_ELEVATION_MM + 100);
  const segments = freeSegments(r.fromMm, r.toMm, blocked).filter(
    ([a, b]) => (!r.mustTouch.start || a <= r.fromMm + 1) && (!r.mustTouch.end || b >= r.toMm - 1),
  );
  const needMm = sum(r.modules.filter((m) => !m.optional).map((m) => m.minMm));
  if (segments.length === 0) return { frame: r.frame, reason: "corner", needMm, haveMm: 0 };

  let best: RunPlan | null = null;
  let tallProblem = false;
  for (const [a, b] of segments) {
    const free = b - a;
    const wallAtStart = a <= r.fromMm + 1;
    const wallAtEnd = b >= r.toMm - 1;
    for (const v of variants(r.modules, free)) {
      const choice = chooseWidths(v.modules, free, p.fillers);
      if (!choice) continue;
      const widths = new Map(v.modules.map((m, i) => [m, choice.widths[i]]));
      // The run closes up against the corner or the wall; what is left stays at the other end.
      const alignEnd = r.mustTouch.end || (!wallAtStart && wallAtEnd);
      const start = alignEnd ? a + choice.leftoverMm : a;
      const base = choice.cost + v.dropped.length * COST.dropped + v.added * COST.added;
      // The order only adds to the cost.
      if (best && base >= best.cost) continue;
      for (const order of orders(v.modules)) {
        const items = place(order, widths, start);
        const extra = orderCost(p, r.frame, items, tallBlocked, windowAt, r.mustTouch);
        if (extra === Infinity) tallProblem = true;
        const cost = base + extra;
        if (cost === Infinity || (best && cost >= best.cost)) continue;
        best = { frame: r.frame, items, dropped: v.dropped, cost };
      }
    }
  }
  if (best) return best;
  const haveMm = Math.max(...segments.map(([a, b]) => b - a));
  return { frame: r.frame, reason: tallProblem ? "tall" : "short", needMm, haveMm };
}

export const isFailure = (r: RunPlan | RunFailure): r is RunFailure => "reason" in r;
