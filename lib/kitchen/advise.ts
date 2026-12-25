import type { RoomContext } from "@/features/furniture/layout/collision";
import { planCeilingExtension } from "@/features/furniture/layout/ceiling-extension";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { findings, type AdviceSeverity, type Finding } from "./advice-rules";
import { editKitchen, type KitchenEdit } from "./edit";
import type { MakeId } from "./fittings";
import { ADVICE_LABELS } from "./labels";

/** Rule-based advice for a kitchen. A fix is a finished, checked layout, so applying it always works. */

export type Advice = { id: string; severity: AdviceSeverity; message: string; itemIds: string[]; fix: LayoutDocument | null };

const MAX_TRIES = 24;
const CEILING_CLEARANCE_MM = 50;
const CEILING_WORTH_MM = 100;
const ORDER: Record<AdviceSeverity, number> = { warning: 0, idea: 1, good: 2 };

const open = (list: readonly Finding[]) => list.filter((f) => f.severity !== "good");
const warnings = (list: readonly Finding[]) => list.filter((f) => f.severity === "warning").length;

function run(ctx: RoomContext, layout: LayoutDocument, edits: KitchenEdit[], makeId: MakeId): LayoutDocument | null {
  let next: LayoutDocument | null = layout;
  for (const edit of edits) next = next && (editKitchen(ctx, next, edit, makeId)?.layout ?? null);
  return next;
}

/** The first change that solves this problem without causing another one. */
function fixFor(ctx: RoomContext, layout: LayoutDocument, all: Finding[], problem: Finding, makeId: MakeId): LayoutDocument | null {
  const rule = problem.id.split(":")[0];
  const same = (list: readonly Finding[]) => open(list).filter((f) => f.id.split(":")[0] === rule).length;
  for (const edits of problem.tries.slice(0, MAX_TRIES)) {
    const next = run(ctx, layout, edits, makeId);
    if (!next) continue;
    const after = findings(ctx, next);
    const worse = warnings(after) > warnings(all) - (problem.severity === "warning" ? 1 : 0);
    if (!worse && same(after) < same(all) && open(after).length < open(all).length) return next;
  }
  return null;
}

function ceilingIdea(ctx: RoomContext, layout: LayoutDocument): Advice[] {
  const uppers = layout.cabinets.filter((c) => categoryOf(c.config) === "wall");
  const free = (c: (typeof uppers)[number]) => ctx.doc.ceilingHeightMm - c.placement.elevationMm - c.config.height;
  const short = uppers.filter((c) => free(c) >= CEILING_WORTH_MM + CEILING_CLEARANCE_MM);
  if (short.length === 0) return [];
  const plan = planCeilingExtension(ctx, layout, short.map((c) => c.id), CEILING_CLEARANCE_MM);
  return plan.ok && plan.layout ? [{ id: "ceiling", severity: "idea", message: ADVICE_LABELS.ceiling, itemIds: short.map((c) => c.id), fix: plan.layout }] : [];
}

export function adviseKitchen(ctx: RoomContext, layout: LayoutDocument, makeId: MakeId = () => crypto.randomUUID()): Advice[] {
  if (layout.cabinets.length === 0) return [];
  const all = findings(ctx, layout);
  const list = all.map((f): Advice => ({ id: f.id, severity: f.severity, message: f.message, itemIds: f.itemIds, fix: f.severity === "good" ? null : fixFor(ctx, layout, all, f, makeId) }));
  return [...list, ...ceilingIdea(ctx, layout)].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export const countAdvice = (advice: readonly Advice[]) => ({
  good: advice.filter((a) => a.severity === "good").length,
  warning: advice.filter((a) => a.severity === "warning").length,
  idea: advice.filter((a) => a.severity === "idea").length,
});
