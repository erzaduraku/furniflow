import { boxesOverlap, roomFit, type RoomContext } from "@/features/furniture/layout/collision";
import { polygonOf } from "@/features/rooms/calculations/geometry";
import type { PlanBox } from "@/features/furniture/layout/types";
import type { TemplateModule } from "@/lib/templates/types";

import { BASE_DEPTH_MM } from "./cabinets";
import { freeFrame, inwardOf, pointAt, type RunFrame } from "./run-frame";
import { chooseWidths } from "./widths";
import { FIT_LABELS } from "./labels";

/** Free way around an island and between two facing runs. */
export const WALKWAY_MM = 900;
/** Cabinet plus the 20 mm worktop overhang in front. */
export const RUN_DEPTH_MM = BASE_DEPTH_MM + 20;
const ISLAND_MAX_MM = 2400;
const SHIFT_STEP_MM = 100;

export type IslandPlan = { frame: RunFrame; items: { module: TemplateModule; widthMm: number; s: number }[] };

/** The island in front of a wall run, facing it, with a walkway on all four sides. */
export function planIsland(ctx: RoomContext, main: RunFrame, modules: readonly TemplateModule[], behindMm = 0): IslandPlan | { reason: string; needMm: number; haveMm: number } {
  const depth = Math.max(...polygonOf(ctx.doc.walls).map((p) => inwardOf(main, p)));
  const front = RUN_DEPTH_MM + WALKWAY_MM;
  const back = front + RUN_DEPTH_MM + behindMm;
  const needDepth = back + WALKWAY_MM;
  const required = modules.filter((m) => !m.optional);
  const minLength = required.reduce((s, m) => s + m.minMm, 0);
  const needWidth = minLength + 2 * WALKWAY_MM;
  if (depth < needDepth) return { reason: FIT_LABELS.noIsland(needDepth, "depth"), needMm: needDepth, haveMm: depth };
  if (main.lengthMm < needWidth) return { reason: FIT_LABELS.noIsland(needWidth, "width"), needMm: needWidth, haveMm: main.lengthMm };

  const available = Math.min(ISLAND_MAX_MM, main.lengthMm - 2 * WALKWAY_MM);
  const lists = [modules, required].filter((list, i, all) => i === 0 || list.length < all[0].length);
  const options = lists.flatMap((list) => {
    const choice = chooseWidths(list, available);
    return choice ? [{ list, choice }] : [];
  });
  const best = options.sort((a, b) => a.choice.cost - b.choice.cost)[0];
  if (!best) return { reason: FIT_LABELS.noIsland(needWidth, "width"), needMm: needWidth, haveMm: main.lengthMm };
  const length = best.choice.widths.reduce((s, w) => s + w, 0);

  const frame = islandFrame(ctx, main, length, behindMm);
  if (frame) {
    let s = 0;
    const items = best.list.map((module, i) => {
      const item = { module, widthMm: best.choice.widths[i], s };
      s += item.widthMm;
      return item;
    });
    return { frame, items };
  }
  return { reason: FIT_LABELS.noPlace, needMm: needDepth, haveMm: depth };
}

/** Longest island this wall leaves room for. */
export const islandRoom = (main: RunFrame) => Math.min(ISLAND_MAX_MM, main.lengthMm - 2 * WALKWAY_MM);

/** Back line of an island of this length in front of a wall run, turned towards it, with `behindMm` more behind it; null without a free place. */
export function islandFrame(ctx: RoomContext, main: RunFrame, length: number, behindMm = 0): RunFrame | null {
  const back = 2 * RUN_DEPTH_MM + WALKWAY_MM;
  const slack = main.lengthMm - length - 2 * WALKWAY_MM;
  const center = (main.lengthMm - length) / 2;
  const shifts = [0];
  for (let d = SHIFT_STEP_MM; d <= slack / 2; d += SHIFT_STEP_MM) shifts.push(d, -d);
  for (const shift of shifts) {
    const from = Math.round(center + shift);
    // Turned towards the wall run, so the island's left end is the run's right end.
    const frame = freeFrame(pointAt(main, from + length, back), main.rotationDeg + 180, length);
    const depthMm = RUN_DEPTH_MM + behindMm;
    const box: PlanBox = { origin: pointAt(frame, 0, -behindMm), rotationDeg: frame.rotationDeg, widthMm: length, depthMm, bottomMm: 0, topMm: 920 };
    const around: PlanBox = { ...box, origin: pointAt(frame, -WALKWAY_MM, -WALKWAY_MM - behindMm), widthMm: length + 2 * WALKWAY_MM, depthMm: depthMm + WALKWAY_MM };
    if (roomFit(ctx, around) !== "inside" || ctx.keepClear.some((k) => boxesOverlap(k.box, k.kind === "obstacle" ? around : box))) continue;
    return frame;
  }
  return null;
}
