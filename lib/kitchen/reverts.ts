import type { CabinetConfig } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { kindOf, moduleName } from "./cabinets";
import { editKitchen } from "./edit";
import type { FillerRules } from "./filler-rules";
import { fillerPlaces } from "./fillers";
import type { KitchenFit } from "./fit";
import { fillerChanges, kindLabel, labelOf, type FitChange, type FitModule, type FitRevert } from "./fit-changes";
import type { MakeId } from "./fittings";
import { FIT_LABELS as L } from "./labels";

const widthOf = (layout: LayoutDocument, id: string) => layout.cabinets.find((c) => c.id === id)?.config.width;
const isLast = (c: FitChange) => c.id === "uppers" || c.id === "low";

/** The name on its card, for a cabinet made from one. */
const nameOf = (config: CabinetConfig, kind: Parameters<typeof kindLabel>[0]) => (config.component ? labelOf({ role: "door", component: config.component }) : kindLabel(kind));

/**
 * The list after something was taken back: each line with the width that stands in the room now, and a line for every
 * other cabinet that got narrower or wider for it.
 */
export function changesNow(ctx: RoomContext, changes: readonly FitChange[], before: LayoutDocument, after: LayoutDocument, modules: readonly FitModule[]): FitChange[] {
  const lines = changes.filter((c) => !c.id.startsWith("filler:") && !isLast(c)).flatMap((c): FitChange[] => {
    const { revert } = c;
    if (!revert || revert.kind === "sink") return [c];
    const config = after.cabinets.find((x) => x.id === revert.itemId)?.config;
    const kind = config && kindOf(config);
    if (!config || !kind || kind === "filler") return [];
    if (revert.kind === "remove") return [{ ...c, title: L.addedTitle(moduleName(kind, config.width)) }];
    return config.width === revert.widthMm ? [] : [{ ...c, title: L.widthTitle(nameOf(config, kind), revert.widthMm, config.width) }];
  });
  const listed = new Set(changes.flatMap((c) => (c.revert && c.revert.kind !== "sink" ? [c.revert.itemId] : [])));
  const beside = after.cabinets.flatMap(({ id, config }): FitChange[] => {
    const kind = kindOf(config);
    const was = widthOf(before, id);
    if (listed.has(id) || kind === "filler" || kind === "upper" || was === undefined || was === config.width) return [];
    const unit = modules.find((m) => m.itemId === id);
    const widthMm = unit?.widthMm ?? was;
    if (widthMm === config.width) return [];
    return [{ id: unit?.id ?? `beside:${id}`, title: L.widthTitle(nameOf(config, kind), widthMm, config.width), reason: L.besideReason, itemIds: [id], revert: { kind: "width", itemId: id, widthMm } }];
  });
  return [...lines, ...beside, ...fillerChanges(fillerPlaces(ctx, after)), ...changes.filter(isLast)];
}

/** One change as it would be taken back in this fit. */
type Wish = { id: string; revert: Exclude<FitRevert, { kind: "sink" }>; change: (layout: LayoutDocument) => FitChange };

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
  const changes = [...lost.map((w) => w.change(layout)), ...fit.changes.filter((c) => !known.has(c.id))];
  return { layout, changes: changesNow(ctx, changes, fit.layout, layout, fit.modules), reverted: reverted.filter((id) => !gone.has(id)) };
}
