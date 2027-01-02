// What keeps a kitchen's cut list from being complete, as a few groups instead of one line per part. Pure.

import type { ManufacturingIssue, ManufacturingMaterial } from "@/engines/manufacturing";
import { previewMaterialLabel } from "@/features/furniture/labels";

import { DONE_LABELS } from "./labels";

const L = DONE_LABELS.blockers;

/**
 * Where a group leads: the supplier list, the kitchen step, or the full list. Slab sizes, lifts and pull-outs cannot be
 * entered anywhere yet, so they only lead to the list.
 */
export type BlockerFix = "hardware" | "kitchen" | "list";
export type Blocker = { text: string; fix: BlockerFix };

/** Kinds the engine picks from the supplier list; lifts and pull-outs are not among them. */
const LISTED = ["hinge", "runner", "legs", "handle"] as const;
const UNLISTED = ["lift", "pullout"] as const;

export function workshopBlockers(issues: readonly ManufacturingIssue[], materials: readonly Pick<ManufacturingMaterial, "id" | "name">[]): Blocker[] {
  const errors = issues.filter((i) => i.severity === "error");
  const nameOf = new Map(materials.map((m) => [m.id, previewMaterialLabel(m)]));
  const namesFor = (codes: string[]) => [...new Set(errors.filter((i) => codes.includes(i.code)).map((i) => nameOf.get(i.materialId ?? "") ?? L.unknownMaterial))];
  const out: Blocker[] = [];

  const missing = new Set(errors.filter((i) => i.code === "hardware_missing").map((i) => i.hardwareCategory));
  const words = (kinds: readonly (keyof typeof L.hardwareKinds)[]) => kinds.filter((k) => missing.has(k)).map((k) => L.hardwareKinds[k]).join(", ");
  if (words(LISTED)) out.push({ text: L.hardware(words(LISTED)), fix: "hardware" });
  if (words(UNLISTED)) out.push({ text: L.hardware(words(UNLISTED)), fix: "list" });

  const groups: [string[], (names: string) => string, BlockerFix][] = [
    [["thickness_mismatch"], L.thickness, "list"],
    [["material_sheet_missing"], L.sheet, "list"],
    [["material_preview_only", "material_unknown", "material_not_board"], L.material, "list"],
    [["material_missing"], () => L.noMaterial, "kitchen"],
    [["banding_thickness", "banding_material_missing"], () => L.banding, "list"],
  ];
  for (const [codes, text, fix] of groups) {
    if (errors.some((i) => codes.includes(i.code))) out.push({ text: text(namesFor(codes).join(", ")), fix });
  }

  const known = new Set(["hardware_missing", ...groups.flatMap(([codes]) => codes)]);
  if (errors.some((i) => !known.has(i.code))) out.push({ text: L.other(out.length > 0), fix: "list" });
  return out;
}
