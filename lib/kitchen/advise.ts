import type { RoomContext } from "@/features/furniture/layout/collision";
import { planCeilingExtension } from "@/features/furniture/layout/ceiling-extension";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { findings, type AdviceSeverity, type Finding } from "./advice-rules";
import { editKitchen, type KitchenEdit } from "./edit";
import type { MakeId } from "./fittings";
import { DEFAULT_FILLER_RULES, type FillerRules } from "./filler-rules";
import { followFillers } from "./fillers";
import { ADVICE_LABELS } from "./labels";
import { isFillerItem } from "./units";

/** Rule-based advice for a kitchen. A fix is a finished, checked layout, so applying it always works. */

export type Advice = { id: string; severity: AdviceSeverity; message: string; itemIds: string[]; fix: LayoutDocument | null; /** Ways out to pick from; then there is no single fix. */ options?: { label: string; layout: LayoutDocument }[] };

const MAX_TRIES = 24;
const CEILING_CLEARANCE_MM = 50;
const CEILING_WORTH_MM = 100;
const ORDER: Record<AdviceSeverity, number> = { warning: 0, idea: 1, good: 2 };

const open = (list: readonly Finding[]) => list.filter((f) => f.severity !== "good");
const warnings = (list: readonly Finding[]) => list.filter((f) => f.severity === "warning").length;

function run(ctx: RoomContext, layout: LayoutDocument, edits: KitchenEdit[], makeId: MakeId, rules: FillerRules): LayoutDocument | null {
  let next: LayoutDocument | null = layout;
  for (const edit of edits) next = next && (editKitchen(ctx, next, edit, makeId, rules)?.layout ?? null);
  return next;
}

/** The first change that solves this problem without causing another one. */
function fixFor(ctx: RoomContext, layout: LayoutDocument, all: Finding[], problem: Finding, makeId: MakeId, rules: FillerRules): LayoutDocument | null {
  const rule = problem.id.split(":")[0];
  const same = (list: readonly Finding[]) => open(list).filter((f) => f.id.split(":")[0] === rule).length;
  for (const edits of problem.tries.slice(0, MAX_TRIES)) {
    const next = run(ctx, layout, edits, makeId, rules);
    if (!next) continue;
    const after = findings(ctx, next, rules);
    const worse = warnings(after) > warnings(all) - (problem.severity === "warning" ? 1 : 0);
    if (!worse && same(after) < same(all) && open(after).length < open(all).length) return next;
  }
  return null;
}

function ceilingIdea(ctx: RoomContext, layout: LayoutDocument, makeId: MakeId, rules: FillerRules): Advice[] {
  const uppers = layout.cabinets.filter((c) => categoryOf(c.config) === "wall" && !isFillerItem(c));
  const free = (c: (typeof uppers)[number]) => ctx.doc.ceilingHeightMm - c.placement.elevationMm - c.config.height;
  const short = uppers.filter((c) => free(c) >= CEILING_WORTH_MM + CEILING_CLEARANCE_MM);
  if (short.length === 0) return [];
  const plan = planCeilingExtension(ctx, layout, short.map((c) => c.id), CEILING_CLEARANCE_MM);
  return plan.ok && plan.layout ? [{ id: "ceiling", severity: "idea", message: ADVICE_LABELS.ceiling, itemIds: short.map((c) => c.id), fix: followFillers(ctx, layout, plan.layout, { makeId, rules }) }] : [];
}

export function adviseKitchen(ctx: RoomContext, layout: LayoutDocument, makeId: MakeId = () => crypto.randomUUID(), rules: FillerRules = DEFAULT_FILLER_RULES): Advice[] {
  if (layout.cabinets.length === 0) return [];
  const all = findings(ctx, layout, rules);
  const list = all.map(({ id, severity, message, itemIds, ...f }): Advice => {
    if (!f.choices) return { id, severity, message, itemIds, fix: severity === "good" ? null : fixFor(ctx, layout, all, { id, severity, message, itemIds, ...f }, makeId, rules) };
    const options = f.choices.flatMap(({ label, edits }) => {
      const next = run(ctx, layout, edits, makeId, rules);
      return next ? [{ label, layout: next }] : [];
    });
    return { id, severity, message, itemIds, fix: null, options };
  });
  return [...list, ...ceilingIdea(ctx, layout, makeId, rules)].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export const countAdvice = (advice: readonly Advice[]) => ({
  good: advice.filter((a) => a.severity === "good").length,
  warning: advice.filter((a) => a.severity === "warning").length,
  idea: advice.filter((a) => a.severity === "idea").length,
});
