import type { CabinetConfig } from "@/engines/cabinet";

import type { LayoutDocument, MaterialPick } from "../layout/types";

/** What the price difference since the editor opened comes from. */
export type ChangeCause = "handles" | "hardware" | "materials" | "other";

const handles = (c: CabinetConfig) => JSON.stringify([c.handle, c.hardwareStyle?.handle, c.hardware.handle]);
const hardware = (c: CabinetConfig) => JSON.stringify([c.hardwareStyle, c.hardware]);
const materials = (c: CabinetConfig) => JSON.stringify([c.materials, c.cabinetMaterial]);

export function changeCause(before: LayoutDocument, after: LayoutDocument): ChangeCause {
  const old = new Map(before.cabinets.map((c) => [c.id, c.config]));
  const changed = (part: (c: CabinetConfig) => string) => after.cabinets.some((c) => old.has(c.id) && part(old.get(c.id)!) !== part(c.config));
  if (changed(handles)) return "handles";
  if (changed(hardware)) return "hardware";
  const tops = (doc: LayoutDocument) => JSON.stringify(doc.countertops.map((t) => t.materialId));
  if (changed(materials) || JSON.stringify(before.materialDefaults ?? {}) !== JSON.stringify(after.materialDefaults ?? {}) || tops(before) !== tops(after)) return "materials";
  return "other";
}

export type MaterialGroup = "fronts" | "drawers" | "upper" | "worktop";

/** The picks behind "Të gjitha frontet", "Vetëm sirtarët", "Vetëm lart" and "Banaku". */
export function picksOfGroup(doc: LayoutDocument, group: MaterialGroup): MaterialPick[] {
  if (group === "worktop") return doc.countertops.map((t) => ({ kind: "countertop", id: t.id }));
  return doc.cabinets
    .filter((c) => {
      if (group === "drawers") return c.config.sections.some((s) => s.front === "drawers");
      if (group === "upper") return c.config.type.startsWith("wall_");
      return c.config.sections.some((s) => s.front !== "open" && s.front !== "niche");
    })
    .map((c) => ({ kind: "part", id: c.id, part: "front" }));
}
