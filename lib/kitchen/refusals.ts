import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { widthLimits } from "./arrange";
import { canDuplicate, type KitchenEdit } from "./edit";
import { DIRECT_LABELS as L } from "./labels";
import { cornersOf, findUnit, kitchenRuns } from "./units";
import { liftLimits, MIN_OVER_WORKTOP_MM } from "./upper-row";

/** The reason, in words for the user, why `editKitchen` said no. */
export function whyRefused(ctx: RoomContext, layout: LayoutDocument, edit: KitchenEdit): string {
  const runs = kitchenRuns(ctx, layout);
  const found = "id" in edit ? findUnit(runs, edit.id) : null;
  if (!found) return L.other;
  const { run, unit } = found;
  switch (edit.type) {
    case "resize": {
      const [min, max] = widthLimits(unit.kind);
      if (min === max) return L.fixedWidth(min);
      return edit.widthMm < min ? L.tooNarrow(min) : edit.widthMm > max ? L.tooWide(max) : L.noWidth;
    }
    case "move": {
      const upper = edit.uppers && findUnit(runs, edit.uppers.ids[0])?.run;
      const rows = [{ units: run.units, ids: [edit.id, ...(edit.ids ?? [])], to: edit.toIndex }, ...(edit.uppers && upper ? [{ units: upper.units, ids: edit.uppers.ids, to: edit.uppers.toIndex }] : [])].map((r) => ({ ...r, mine: r.units.filter((u) => r.ids.includes(u.id)) }));
      const corners = cornersOf(layout);
      if (rows.some((r) => r.mine.some((u) => corners.has(u.id)))) return L.corner;
      return rows.some((r) => r.to < 0 || r.to > r.units.length - r.mine.length) ? L.rowEnd : L.noPlace;
    }
    case "duplicate":
      return canDuplicate(unit.kind) ? L.noCopy : L.noCopyKind;
    case "lift": {
      const [min, max] = liftLimits(ctx, layout, edit.id);
      return edit.elevationMm < min ? L.tooLow(MIN_OVER_WORKTOP_MM) : edit.elevationMm > max ? L.ceiling : L.noHeight;
    }
    default:
      return L.other;
  }
}
