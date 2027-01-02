import { FILLER_WIDTH_RANGE, isFloatingShelf } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import type { Interval } from "./run-frame";
import { kitchenRuns, TOUCH_MM, unitEnd, type KitchenRun } from "./units";

/** The second row stands on the upper one, never in the air or on a floating shelf. */

/** Stretches of the upper row whose top is at this height; a gap a filler closes does not interrupt them. */
export function carriedBy(layout: LayoutDocument, upper: KitchenRun | undefined, topMm: number): Interval[] {
  const out: Interval[] = [];
  for (const u of upper?.units ?? []) {
    const c = layout.cabinets.find((x) => x.id === u.id);
    if (!c || isFloatingShelf(c.config) || Math.abs(c.placement.elevationMm + c.config.height - topMm) > TOUCH_MM) continue;
    const last = out.at(-1);
    if (last && u.s - last[1] <= FILLER_WIDTH_RANGE[1]) last[1] = Math.max(last[1], unitEnd(u));
    else out.push([u.s, unitEnd(u)]);
  }
  return out;
}

/** Cabinets of the second row with nothing under a part of them. */
export function floating(ctx: RoomContext, layout: LayoutDocument): string[] {
  const runs = kitchenRuns(ctx, layout);
  return runs
    .filter((r) => r.level === "second")
    .flatMap((run) => {
      const upper = runs.find((r) => r.level === "upper" && r.frame.wallId === run.frame.wallId);
      return run.units.filter((u) => {
        const bottom = layout.cabinets.find((c) => c.id === u.id)?.placement.elevationMm ?? 0;
        return !carriedBy(layout, upper, bottom).some(([a, b]) => a <= u.s + TOUCH_MM && b >= unitEnd(u) - TOUCH_MM);
      });
    })
    .map((u) => u.id);
}
