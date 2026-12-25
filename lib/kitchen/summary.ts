import { objectsOf } from "@/features/furniture/layout/objects";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { KitchenShape } from "@/lib/templates/types";

import { DISHWASHER_ID } from "./fittings";
import { gapsOf, kitchenRuns } from "./units";
import { FILLER_MIN_MM } from "./widths";

export type KitchenSummary = { base: number; tall: number; uppers: number; dishwashers: number; hood: boolean; fillers: number; worktopM: number };

const FILLER_MAX_MM = 300;

export function kitchenSummary(ctx: RoomContext, layout: LayoutDocument): KitchenSummary {
  const count = (category: "base" | "wall" | "tall") => layout.cabinets.filter((c) => categoryOf(c.config) === category).length;
  const fillers = kitchenRuns(ctx, layout)
    .filter((r) => r.level === "base")
    .flatMap((r) => gapsOf(ctx, layout, r))
    .filter((g) => !g.open && g.to - g.from >= FILLER_MIN_MM && g.to - g.from <= FILLER_MAX_MM).length;
  const worktopMm = layout.countertops.reduce((s, t) => s + t.lengthMm + t.overhang.left + t.overhang.right, 0);
  return {
    base: count("base"),
    tall: count("tall"),
    uppers: count("wall"),
    dishwashers: objectsOf(layout).filter((o) => o.catalogId === DISHWASHER_ID).length,
    hood: objectsOf(layout).some((o) => o.catalogId.startsWith("aspirator") || o.catalogId.startsWith("pllake-me-aspirator")),
    fillers,
    worktopM: Math.round(worktopMm / 10) / 100,
  };
}

/** The shape of the kitchen as it stands, for one that was reopened or edited by hand. */
export function kitchenShape(ctx: RoomContext, layout: LayoutDocument): KitchenShape {
  const runs = kitchenRuns(ctx, layout);
  if (runs.some((r) => r.frame.wallId === null)) return "island";
  const walls = new Set(runs.filter((r) => r.level === "base").map((r) => r.frame.wallId)).size;
  return walls >= 3 ? "u" : walls === 2 ? "l" : "row";
}
