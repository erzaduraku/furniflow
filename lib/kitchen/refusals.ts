import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { widthLimits } from "./arrange";
import { canDuplicate, type KitchenEdit } from "./edit";
import { DIRECT_LABELS as L } from "./labels";
import { findUnit, kitchenRuns } from "./units";
import { liftLimits, MIN_OVER_WORKTOP_MM } from "./upper-row";

/** The reason, in words for the user, why `editKitchen` said no. */
export function whyRefused(ctx: RoomContext, layout: LayoutDocument, edit: KitchenEdit): string {
  const found = "id" in edit ? findUnit(kitchenRuns(ctx, layout), edit.id) : null;
  if (!found) return L.other;
  const { run, unit } = found;
  switch (edit.type) {
    case "resize": {
      const [min, max] = widthLimits(unit.kind);
      if (min === max) return L.fixedWidth(min);
      return edit.widthMm < min ? L.tooNarrow(min) : edit.widthMm > max ? L.tooWide(max) : L.noWidth;
    }
    case "move": {
      const ids = new Set([edit.id, ...(edit.ids ?? [])]);
      const mine = run.units.filter((u) => ids.has(u.id));
      if (mine.some((u) => u.kind === "corner")) return L.corner;
      return edit.toIndex < 0 || edit.toIndex > run.units.length - mine.length ? L.rowEnd : L.noPlace;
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
