import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { editKitchen, type EditResult, type KitchenEdit } from "./edit";
import { DEFAULT_FILLER_RULES, type FillerRules } from "./filler-rules";
import type { MakeId } from "./fittings";
import { withClearWorktops } from "./on-worktop";
import { whyRefused } from "./refusals";
import { findUnit, isFillerItem, kitchenRuns } from "./units";

/** Several kitchen edits as one change: all of them or none. */

const newId: MakeId = () => crypto.randomUUID();

export type Batch = { result: EditResult | null; /** Copies made on the way. */ made: string[]; /** Why the first refused edit is not possible. */ reason: string | null };

/** Applies the edits one after the other and stops at the first one that is refused. */
export function runEdits(ctx: RoomContext, layout: LayoutDocument, edits: readonly KitchenEdit[], makeId: MakeId = newId, rules: FillerRules = DEFAULT_FILLER_RULES): Batch {
  return withClearWorktops<Batch>(
    ctx,
    layout,
    (clear) => runCleared(ctx, clear, edits, makeId, rules),
    (batch) => batch.result?.layout ?? null,
    (batch, next) => ({ ...batch, result: batch.result && { ...batch.result, layout: next } }),
  );
}

function runCleared(ctx: RoomContext, layout: LayoutDocument, edits: readonly KitchenEdit[], makeId: MakeId, rules: FillerRules): Batch {
  let result: EditResult = { layout, selectId: null };
  const made: string[] = [];
  for (const edit of edits) {
    const next = editKitchen(ctx, result.layout, edit, makeId, rules);
    if (!next) return { result: null, made, reason: whyRefused(ctx, result.layout, edit) };
    if (edit.type === "duplicate" && next.selectId) made.push(next.selectId);
    result = next;
  }
  return { result, made, reason: null };
}

/** Several edits as one: the finished kitchen, or null when one of them is not possible. */
export const editKitchenAll = (...args: Parameters<typeof runEdits>): EditResult | null => runEdits(...args).result;

/** The chosen cabinets once more, in their order, right behind the last one of each row. */
function copyOnce(ctx: RoomContext, layout: LayoutDocument, ids: ReadonlySet<string>, makeId: MakeId, rules: FillerRules): { layout: LayoutDocument; ids: string[] } | null {
  let next = layout;
  const made: string[] = [];
  for (const run of kitchenRuns(ctx, layout)) {
    const mine = run.units.filter((u) => ids.has(u.id));
    let after = mine[mine.length - 1]?.id;
    for (const { id } of mine) {
      const last = findUnit(kitchenRuns(ctx, next), after);
      const result = last && editKitchen(ctx, next, { type: "duplicate", id, toIndex: last.index + 1 }, makeId, rules);
      if (!result?.selectId) return null;
      next = result.layout;
      after = result.selectId;
      made.push(after);
    }
  }
  return made.length ? { layout: next, ids: made } : null;
}

export type Copies = { layout: LayoutDocument; /** How often the cabinets were copied. */ added: number; ids: string[] };

/** Up to `times` copies: as many as fit. Null when not even one does. */
export function copyTimes(ctx: RoomContext, layout: LayoutDocument, ids: readonly string[], times: number, makeId: MakeId = newId, rules: FillerRules = DEFAULT_FILLER_RULES): Copies | null {
  return withClearWorktops<Copies | null>(ctx, layout, (clear) => copyCleared(ctx, clear, ids, times, makeId, rules), (copies) => copies?.layout ?? null, (copies, next) => copies && { ...copies, layout: next });
}

function copyCleared(ctx: RoomContext, layout: LayoutDocument, ids: readonly string[], times: number, makeId: MakeId, rules: FillerRules): Copies | null {
  let done = null as Copies | null;
  let from = new Set(ids);
  for (let i = 0; i < times; i++) {
    const next = copyOnce(ctx, done?.layout ?? layout, from, makeId, rules);
    if (!next) break;
    done = { layout: next.layout, added: i + 1, ids: [...(done?.ids ?? []), ...next.ids] };
    from = new Set(next.ids);
  }
  return done;
}

/** This cabinet and the others of the same type and width. */
export function sameCabinets(layout: LayoutDocument, id: string): string[] {
  const one = layout.cabinets.find((c) => c.id === id);
  if (!one || isFillerItem(one)) return [];
  return layout.cabinets.filter((c) => c.config.type === one.config.type && c.config.width === one.config.width).map((c) => c.id);
}
