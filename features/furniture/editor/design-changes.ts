import type { LayoutDocument, MaterialPick } from "../layout/types";

export type MaterialGroup = "fronts" | "drawers" | "upper" | "worktop";

/** The picks behind "Të gjitha frontet", "Vetëm sirtarët", "Vetëm lart" and "Banaku". */
export function picksOfGroup(doc: LayoutDocument, group: MaterialGroup): MaterialPick[] {
  if (group === "worktop") return doc.countertops.map((t) => ({ kind: "countertop", id: t.id }));
  return doc.cabinets
    .filter((c) => {
      // A filler takes the front of the cabinet next to it.
      if (c.config.filler) return false;
      if (group === "drawers") return c.config.sections.some((s) => s.front === "drawers");
      if (group === "upper") return c.config.type.startsWith("wall_");
      return c.config.sections.some((s) => s.front !== "open" && s.front !== "niche");
    })
    .map((c) => ({ kind: "part", id: c.id, part: "front" }));
}
