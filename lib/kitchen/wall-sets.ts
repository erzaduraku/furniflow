import type { RoomContext } from "@/features/furniture/layout/collision";
import { cross, dot, wallDirection } from "@/features/rooms/calculations/geometry";
import type { KitchenShape, RunSide, TemplateModule, TemplateRun, UpperStyle } from "@/lib/templates/types";

import { CORNER_OFFSET_MM } from "./cabinets";
import type { RunModule, RunRequest } from "./fit-run";
import { wallRunFrame, type RunFrame } from "./run-frame";

/** Which walls a kitchen shape can use, and which modules go on each of them. */

export type WallSet = { main: RunFrame; left?: RunFrame; right?: RunFrame };

export type PinnedRole = "sink" | "hob" | "fridge";
/** Wall ids chosen by the user for the fixed points. */
export type Pins = Partial<Record<PinnedRole, string>>;

/** An ordinary inside corner: perpendicular walls with the room between them. */
function isCorner(ctx: RoomContext, from: number, to: number): boolean {
  const a = wallDirection(ctx.doc.walls[from]);
  const b = wallDirection(ctx.doc.walls[to]);
  return Math.abs(dot(a, b)) < 0.01 && cross(a, b) * ctx.orient > 0;
}

export function wallSets(ctx: RoomContext, shape: KitchenShape): WallSet[] {
  const n = ctx.frames.length;
  const out: WallSet[] = [];
  ctx.frames.forEach((f, i) => {
    const main = wallRunFrame(f);
    if (shape === "row" || shape === "island") {
      out.push({ main });
      return;
    }
    const prev = (i - 1 + n) % n;
    const next = (i + 1) % n;
    const prevOk = isCorner(ctx, prev, i);
    const nextOk = isCorner(ctx, i, next);
    const prevFrame = wallRunFrame(ctx.frames[prev]);
    const nextFrame = wallRunFrame(ctx.frames[next]);
    const [left, leftOk, right, rightOk] = f.forward ? [prevFrame, prevOk, nextFrame, nextOk] : [nextFrame, nextOk, prevFrame, prevOk];
    if (shape === "u") {
      if (leftOk && rightOk) out.push({ main, left, right });
      return;
    }
    if (leftOk) out.push({ main, left });
    if (rightOk) out.push({ main, right });
  });
  return out;
}

export const sidesOf = (set: WallSet) => (["main", "left", "right"] as const).filter((s) => set[s]);
export type WallSide = "main" | "left" | "right";

export type SideModules = Partial<Record<WallSide, RunModule[]>>;

const indexed = (runs: readonly TemplateRun[], mirrored: boolean): SideModules => {
  let index = 0;
  const out: SideModules = {};
  for (const run of runs) {
    if (run.side === "island") continue;
    const first = index;
    const last = first + run.modules.length - 1;
    out[run.side] = run.modules.map((m, i) => ({ ...m, templateIndex: index++, home: mirrored ? last - i : first + i }));
  }
  return out;
};

/** The template's modules on the sides of this wall set; an L drawn to the left is mirrored for a right corner. */
export function modulesFor(runs: readonly TemplateRun[], set: WallSet): { modules: SideModules; uppers: Map<WallSide, UpperStyle>; mirrored: boolean } {
  const templateSide = runs.find((r) => r.side === "left" || r.side === "right")?.side;
  const isU = runs.some((r) => r.side === "left") && runs.some((r) => r.side === "right");
  const mirrored = !isU && templateSide !== undefined && !set[templateSide as WallSide];
  const flip = (side: RunSide): RunSide => (side === "left" ? "right" : side === "right" ? "left" : side);
  const used = mirrored ? runs.map((r) => ({ ...r, side: flip(r.side), modules: [...r.modules].reverse() })) : runs;
  return { modules: indexed(used, mirrored), uppers: new Map(used.flatMap((r) => (r.uppers && r.side !== "island" ? [[r.side, r.uppers] as const] : []))), mirrored };
}

const ROLE_GROUPS: Record<PinnedRole, ReadonlySet<TemplateModule["role"]>> = {
  sink: new Set(["sink", "dishwasher"]),
  hob: new Set(["hob"]),
  fridge: new Set(["fridge", "oven", "tall"]),
};

/** Every way to give the sink group, the hob and the tall units to the walls, the template's own way first. */
export function assignments(modules: SideModules, set: WallSet, pins: Pins): { modules: SideModules; moves: number }[] {
  const sides = sidesOf(set);
  const roles = Object.keys(ROLE_GROUPS) as PinnedRole[];
  let list = [{ modules, moves: 0 }];
  for (const role of roles) {
    const group = ROLE_GROUPS[role];
    const home = sides.find((s) => modules[s]?.some((m) => group.has(m.role)));
    if (!home) continue;
    const pinned = pins[role];
    const targets = pinned ? sides.filter((s) => set[s]!.wallId === pinned) : [home, ...sides.filter((s) => s !== home)];
    list = targets.flatMap((target) => list.map((v) => (target === home ? v : { modules: moveGroup(v.modules, group, home, target), moves: v.moves + 1 })));
  }
  return list;
}

function moveGroup(modules: SideModules, group: ReadonlySet<string>, from: WallSide, to: WallSide): SideModules {
  const moving = (modules[from] ?? []).filter((m) => group.has(m.role));
  const target = modules[to] ?? [];
  const endCorner = target.length > 1 && target[target.length - 1].role === "corner";
  const at = endCorner ? target.length - 1 : target.length;
  return { ...modules, [from]: (modules[from] ?? []).filter((m) => !group.has(m.role)), [to]: [...target.slice(0, at), ...moving, ...target.slice(at)] };
}

/** Part of the wall a side may use: the corner cabinet on the main wall covers the end of the neighbouring runs. */
export function runRequest(set: WallSet, side: WallSide, modules: RunModule[], cornerMm = CORNER_OFFSET_MM): RunRequest {
  const frame = set[side]!;
  if (side === "left") return { frame, modules, fromMm: 0, toMm: frame.lengthMm - cornerMm, mustTouch: { start: false, end: true } };
  if (side === "right") return { frame, modules, fromMm: cornerMm, toMm: frame.lengthMm, mustTouch: { start: true, end: false } };
  return { frame, modules, fromMm: 0, toMm: frame.lengthMm, mustTouch: { start: Boolean(set.left), end: Boolean(set.right) } };
}
