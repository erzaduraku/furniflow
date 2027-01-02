import { isPanel } from "@/engines/cabinet";
import { newLayoutIssues, validateLayout, type RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { writeRun } from "./edit";
import { withoutFillers } from "./fillers";
import { placeAfter, placeOf } from "./panels";
import { floating } from "./second-row";
import { isCornerUnit, isShelfUnit, kitchenRuns, TOUCH_MM, unitEnd, type KitchenRun, type Unit } from "./units";

/** The row with everything beyond `index` moved away until `roomMm` are free there; null when a corner is in the way. */
function movedAway(run: KitchenRun, index: number, side: "left" | "right", roomMm: number): Unit[] | null {
  const units = run.units.map((u) => ({ ...u }));
  const dir = side === "right" ? 1 : -1;
  let edge = side === "right" ? unitEnd(units[index]) + roomMm : units[index].s - roomMm;
  for (let i = index + dir; i >= 0 && i < units.length; i += dir) {
    const u = units[i];
    if (side === "right" ? u.s >= edge : unitEnd(u) <= edge) break;
    if (isCornerUnit(u)) return null;
    u.s = side === "right" ? edge : edge - u.widthMm;
    edge = side === "right" ? unitEnd(u) : u.s;
  }
  return units;
}

/** A floating shelf that came against a cabinet with an end panel leaves room for that panel; when it cannot, the cabinet does. */
export function withPanelRoom(ctx: RoomContext, before: LayoutDocument, after: LayoutDocument): LayoutDocument {
  let layout = after;
  const runsBefore = kitchenRuns(ctx, before);
  for (const panel of before.cabinets.filter((c) => isPanel(c.config))) {
    const was = placeOf(runsBefore, panel);
    const place = was && was.side !== "front" ? placeAfter(layout, kitchenRuns(ctx, layout), was) : null;
    if (!place || place.side === "front") continue;
    const { run, unit, side } = place;
    const index = run.units.indexOf(unit);
    const next = run.units[index + (side === "right" ? 1 : -1)];
    if (!next || !isShelfUnit(layout, next)) continue;
    const free = side === "right" ? next.s - unitEnd(unit) : unit.s - unitEnd(next);
    if (free < -TOUCH_MM || free >= panel.config.width) continue;
    const bare = withoutFillers(layout);
    const [known, loose] = [validateLayout(ctx, bare), new Set(floating(ctx, bare))];
    const tries = [movedAway(run, index, side, panel.config.width), movedAway(run, run.units.indexOf(next), side === "right" ? "left" : "right", panel.config.width)];
    for (const units of tries) {
      const moved = units && writeRun(layout, run, units);
      const b = moved && withoutFillers(moved);
      if (!b || newLayoutIssues(known, validateLayout(ctx, b)).length > 0 || !floating(ctx, b).every((id) => loose.has(id))) continue;
      layout = moved;
      break;
    }
  }
  return layout;
}
