import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { editKitchen } from "./edit";
import type { FillerRules } from "./filler-rules";
import type { KitchenFit } from "./fit";
import type { FitChange, FitRevert } from "./fit-changes";
import type { MakeId } from "./fittings";
import { FIT_LABELS as L } from "./labels";

/** One change as it would be taken back in this fit. */
type Wish = { id: string; revert: Exclude<FitRevert, { kind: "sink" }>; change: (layout: LayoutDocument) => FitChange };

const widthOf = (layout: LayoutDocument, id: string) => layout.cabinets.find((c) => c.id === id)?.config.width;

function wishOf(fit: KitchenFit, id: string): Wish | null {
  const unit = fit.modules.find((m) => m.id === id);
  if (unit) {
    const revert = { kind: "width", itemId: unit.itemId, widthMm: unit.widthMm } as const;
    // The width it has now, which is not always the one of the fit: the cabinets beside it may have taken more.
    const change = (layout: LayoutDocument) => ({ id, title: L.widthTitle(unit.label, unit.widthMm, widthOf(layout, unit.itemId)!), reason: L.revertLost, itemIds: [unit.itemId], revert });
    return { id, revert, change };
  }
  const added = fit.changes.find((c) => c.id === id);
  return added?.revert?.kind === "remove" ? { id, revert: added.revert, change: () => ({ ...added, reason: L.revertLost }) } : null;
}

const holds = (layout: LayoutDocument, { revert }: Wish) =>
  revert.kind === "width" ? widthOf(layout, revert.itemId) === revert.widthMm : ![...layout.cabinets, ...(layout.objects ?? [])].some((i) => i.id === revert.itemId);

/**
 * Takes the changes the user already took back (`reverted`, oldest first) back in a new fit of the same kitchen too.
 * One that has no room any more is listed first, with the reason.
 */
export function keepReverts(ctx: RoomContext, fit: KitchenFit, reverted: readonly string[], rules?: FillerRules, makeId?: MakeId): { layout: LayoutDocument; changes: FitChange[]; reverted: string[] } {
  const wishes = reverted.flatMap((id) => wishOf(fit, id) ?? []);
  let layout = fit.layout;
  // Again after every success: one that is taken back can make room for another. The latest choice goes first.
  for (let progress = true; progress; ) {
    progress = false;
    for (const wish of [...wishes].reverse()) {
      if (holds(layout, wish)) continue;
      const { revert } = wish;
      const edit = revert.kind === "width" ? ({ type: "resize", id: revert.itemId, widthMm: revert.widthMm } as const) : ({ type: "remove", id: revert.itemId } as const);
      const next = editKitchen(ctx, layout, edit, makeId, rules)?.layout;
      // Never at the cost of another one.
      if (!next || !holds(next, wish) || wishes.some((w) => holds(layout, w) && !holds(next, w))) continue;
      layout = next;
      progress = true;
    }
  }
  const lost = wishes.filter((w) => !holds(layout, w));
  const gone = new Set(lost.map((w) => w.id));
  const known = new Set(wishes.map((w) => w.id));
  return { layout, changes: [...lost.map((w) => w.change(layout)), ...fit.changes.filter((c) => !known.has(c.id))], reverted: reverted.filter((id) => !gone.has(id)) };
}
