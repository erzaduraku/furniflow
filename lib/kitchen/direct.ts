import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { WIDTH_STEP_MM } from "@/lib/templates/types";

import { canBeWide, limitsOf, type Edge } from "./arrange";
import type { KitchenEdit } from "./edit";
import { runEdits } from "./edit-many";
import { DEFAULT_FILLER_RULES, type FillerRules } from "./filler-rules";
import type { MakeId } from "./fittings";
import { DIRECT_LABELS as L } from "./labels";
import { standAt } from "./reorder";
import { findUnit, kitchenRuns, TOUCH_MM, unitEnd, type KitchenRun, type Unit } from "./units";
import { LIFT_STEP_MM, worktopTop } from "./upper-row";

/** What a drag on the drawing means: the way of the pointer in millimetres turned into kitchen edits. */

export type Drag =
  | { kind: "width"; id: string; edge: Edge }
  | { kind: "move" | "copy"; id: string; ids: readonly string[] }
  | { kind: "height"; id: string };

/** Sides of a cabinet that can be pulled: none for fixed widths, one for a corner cabinet. */
export function pullableEdges(run: KitchenRun, unit: Unit, layout: LayoutDocument): Edge[] {
  const [min, max] = limitsOf(unit);
  if (min === max || !run.units.includes(unit)) return [];
  const corner = layout.cabinets.find((c) => c.id === unit.id)?.config.blindCorner;
  return corner ? [corner.side === "left" ? "right" : "left"] : ["left", "right"];
}

const middle = (u: Unit) => u.s + u.widthMm / 2;

/** Place of the dragged cabinets among the others: they pass a cabinet when their front edge reaches its middle. */
export function dropIndex(units: readonly Unit[], ids: ReadonlySet<string>, id: string, deltaMm: number): number {
  const at = units.findIndex((u) => u.id === id);
  const [start, end] = [units[at].s + deltaMm, unitEnd(units[at]) + deltaMm];
  return units.filter((u, i) => !ids.has(u.id) && (i < at ? start > middle(u) : end > middle(u))).length;
}

/** Place of a copy in the row; the originals stay where they are. */
function copyIndex(units: readonly Unit[], id: string, deltaMm: number): number {
  const centre = middle(units.find((u) => u.id === id)!) + deltaMm;
  return units.filter((u) => middle(u) < centre).length;
}

/**
 * The dragged cabinets row by row, the row under the pointer first. The other rows of the same wall go along; on another
 * wall the way of the pointer means nothing, so cabinets there stay.
 */
export function draggedRows(runs: readonly KitchenRun[], { id, ids }: { id: string; ids: readonly string[] }): { run: KitchenRun; units: Unit[] }[] {
  const own = findUnit(runs, id)?.run;
  if (!own) return [];
  const others = runs.filter((r) => r !== own && own.frame.wallId !== null && r.frame.wallId === own.frame.wallId);
  return [own, ...others].map((run) => ({ run, units: run.units.filter((u) => u.id === id || ids.includes(u.id)) })).filter((r) => r.units.length > 0);
}

type RowMove = { run: KitchenRun; /** Cabinets of the row, in their order. */ ids: string[]; id: string; toIndex: number };

/** Moves in several rows as edits. The uppers go in one step with the row under them. */
export function moveEdits(rows: readonly RowMove[]): KitchenEdit[] {
  const partner = (row: RowMove) => rows.find((r) => r !== row && row.run.frame.wallId !== null && r.run.frame.wallId === row.run.frame.wallId && [row, r].every((x) => x.run.level === "base" || x.run.level === "upper") && r.run.level !== row.run.level);
  const changes = (row: RowMove) => !standAt(row.run.units, new Set(row.ids), row.toIndex);
  return rows.flatMap((row): KitchenEdit[] => {
    const other = partner(row);
    if (!changes(row) || (row.run.level === "upper" && other && changes(other))) return [];
    const { id, ids, toIndex } = row;
    return [{ type: "move", id, ids, toIndex, ...(other && row.run.level === "base" ? { uppers: { ids: other.ids, toIndex: other.toIndex } } : {}) }];
  });
}

const steps = (mm: number, step: number) => Math.round(mm / step) * step;

export type Plan = { edits: KitchenEdit[]; /** Width of the cabinet, or height of the row over the worktop. */ valueMm: number | null };

/** The edits for a drag of `deltaMm` along the row (or upwards); none while nothing would change. */
export function planDrag(ctx: RoomContext, layout: LayoutDocument, drag: Drag, deltaMm: number): Plan {
  const runs = kitchenRuns(ctx, layout);
  const unit = findUnit(runs, drag.id)?.unit;
  if (!unit) return { edits: [], valueMm: null };
  if (drag.kind === "width") {
    const grown = drag.edge === "right" ? deltaMm : -deltaMm;
    const wanted = Math.abs(grown) < WIDTH_STEP_MM / 2 ? unit.widthMm : Math.max(WIDTH_STEP_MM, steps(unit.widthMm + grown, WIDTH_STEP_MM));
    // A library cabinet jumps from one of its widths to the next.
    return planValue(ctx, layout, drag, unit.widths && !canBeWide(unit, wanted) ? unit.widths.reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a)) : wanted);
  }
  if (drag.kind === "height") {
    const top = worktopTop(layout);
    const now = layout.cabinets.find((c) => c.id === drag.id)?.placement.elevationMm ?? 0;
    return planValue(ctx, layout, drag, (Math.abs(deltaMm) < LIFT_STEP_MM / 2 ? now : steps(now + deltaMm, LIFT_STEP_MM)) - top);
  }
  const rows = draggedRows(runs, drag).map(({ run, units }) => {
    const ids = units.map((u) => u.id);
    // In the row under the pointer the pressed cabinet leads, in the others the one at the front.
    return { run, ids, id: ids.includes(drag.id) ? drag.id : ids[deltaMm > 0 ? ids.length - 1 : 0] };
  });
  if (drag.kind === "copy")
    return {
      edits: rows.flatMap(({ run, ids, id: lead }) => {
        const at = copyIndex(run.units, lead, deltaMm);
        return ids.map((id, i): KitchenEdit => ({ type: "duplicate", id, toIndex: at + i }));
      }),
      valueMm: null,
    };
  return { edits: moveEdits(rows.map((row) => ({ ...row, toIndex: dropIndex(row.run.units, new Set(row.ids), row.id, deltaMm) }))), valueMm: null };
}

/** The edit for an exact number: the width, or the height over the worktop. */
export function planValue(ctx: RoomContext, layout: LayoutDocument, drag: Extract<Drag, { kind: "width" | "height" }>, valueMm: number): Plan {
  if (drag.kind === "height") {
    const elevationMm = Math.round(worktopTop(layout) + valueMm);
    const now = layout.cabinets.find((c) => c.id === drag.id)?.placement.elevationMm;
    return { edits: elevationMm === now ? [] : [{ type: "lift", id: drag.id, elevationMm }], valueMm };
  }
  const now = findUnit(kitchenRuns(ctx, layout), drag.id)?.unit.widthMm;
  return { edits: valueMm === now ? [] : [{ type: "resize", id: drag.id, widthMm: valueMm, edge: drag.edge }], valueMm };
}

export type Outcome = { layout: LayoutDocument | null; /** Cabinets to select afterwards. */ ids: string[]; reason: string | null };

/** The kitchen after the plan, or the reason why it is not possible. */
export function runPlan(ctx: RoomContext, layout: LayoutDocument, drag: Drag, plan: Plan, makeId: MakeId, rules: FillerRules = DEFAULT_FILLER_RULES): Outcome {
  const kept = drag.kind === "move" || drag.kind === "copy" ? [...new Set([drag.id, ...drag.ids])] : [drag.id];
  const { result, made, reason } = runEdits(ctx, layout, plan.edits, makeId, rules);
  return { layout: result?.layout ?? null, ids: result && made.length ? made : kept, reason };
}

export type Landing = { s: number; text: string };

/** Where a cabinet now touches its neighbour or the wall, for the green line. */
export function landingOf(ctx: RoomContext, layout: LayoutDocument, id: string): Landing | null {
  const found = findUnit(kitchenRuns(ctx, layout), id);
  if (!found) return null;
  const { run, unit, index } = found;
  const nameOf = (u: Unit) => [...layout.cabinets, ...(layout.objects ?? [])].find((x) => x.id === u.id)?.name ?? "";
  const [left, right] = [run.units[index - 1], run.units[index + 1]];
  if (left && Math.abs(unitEnd(left) - unit.s) <= TOUCH_MM) return { s: unit.s, text: L.besideUnit(nameOf(left)) };
  if (run.frame.wallId && unit.s <= TOUCH_MM) return { s: unit.s, text: L.besideWall };
  if (right && Math.abs(right.s - unitEnd(unit)) <= TOUCH_MM) return { s: unitEnd(unit), text: L.besideUnit(nameOf(right)) };
  if (run.frame.wallId && Math.abs(run.frame.lengthMm - unitEnd(unit)) <= TOUCH_MM) return { s: unitEnd(unit), text: L.besideWall };
  return null;
}

/** A typed size: centimetres as on the screen; numbers from 150 up can only be millimetres. */
export function parseSize(text: string): number | null {
  const typed = text.trim().replace(",", ".");
  if (!/^\d+(\.\d)?$/.test(typed)) return null;
  const value = Number(typed);
  return Math.round(value >= 150 ? value : value * 10) || null;
}
