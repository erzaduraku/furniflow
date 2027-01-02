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
/** The row of the last step a group belongs to: the cut list, the sheet plan, or edging and hardware. */
export type WorkshopRow = "list" | "plan" | "hardware";
/** `all`: the error leaves something out of every row, so none of them is ready. */
export type Blocker = { text: string; fix: BlockerFix; row: WorkshopRow | "all" };

/** Kinds the engine picks from the supplier list; lifts and pull-outs are not among them. */
const LISTED = ["hinge", "runner", "legs", "handle"] as const;
const UNLISTED = ["lift", "pullout"] as const;
/** Errors without a text of their own that do not belong to the cut list row. */
const OTHER_ROWS: Record<string, Blocker["row"]> = {
  cabinet_invalid: "all",
  part_unplaced: "plan",
  part_exceeds_sheet: "plan",
  grain_prevents_fit: "plan",
  hinge_rule_missing: "hardware",
  hardware_unknown: "hardware",
  banding_material_category: "hardware",
  banding_thickness_mismatch: "hardware",
};

export function workshopBlockers(issues: readonly ManufacturingIssue[], materials: readonly Pick<ManufacturingMaterial, "id" | "name">[]): Blocker[] {
  const errors = issues.filter((i) => i.severity === "error");
  const nameOf = new Map(materials.map((m) => [m.id, previewMaterialLabel(m)]));
  const namesFor = (codes: string[]) => [...new Set(errors.filter((i) => codes.includes(i.code)).map((i) => nameOf.get(i.materialId ?? "") ?? L.unknownMaterial))];
  const out: Blocker[] = [];

  const missing = new Set(errors.filter((i) => i.code === "hardware_missing").map((i) => i.hardwareCategory));
  const words = (kinds: readonly (keyof typeof L.hardwareKinds)[]) => kinds.filter((k) => missing.has(k)).map((k) => L.hardwareKinds[k]).join(", ");
  if (words(LISTED)) out.push({ text: L.hardware(words(LISTED)), fix: "hardware", row: "hardware" });
  if (words(UNLISTED)) out.push({ text: L.hardware(words(UNLISTED)), fix: "list", row: "hardware" });
  // Results stored before the kind was recorded.
  if (missing.size && !words(LISTED) && !words(UNLISTED)) out.push({ text: L.hardwareUnknown, fix: "list", row: "hardware" });

  const groups: [string[], (names: string) => string, BlockerFix, WorkshopRow][] = [
    [["thickness_mismatch"], L.thickness, "list", "list"],
    [["material_sheet_missing"], L.sheet, "list", "plan"],
    [["material_preview_only", "material_unknown", "material_not_board"], L.material, "list", "list"],
    [["material_missing"], () => L.noMaterial, "kitchen", "list"],
    [["banding_thickness", "banding_material_missing"], () => L.banding, "list", "hardware"],
  ];
  for (const [codes, text, fix, row] of groups) {
    if (errors.some((i) => codes.includes(i.code))) out.push({ text: text(namesFor(codes).join(", ")), fix, row });
  }

  const known = new Set(["hardware_missing", ...groups.flatMap(([codes]) => codes)]);
  const rest = errors.filter((i) => !known.has(i.code));
  const rowOf = (code: string): Blocker["row"] => OTHER_ROWS[code] ?? "list";
  for (const row of new Set(rest.map((i) => rowOf(i.code)))) out.push({ text: L.other(out.length > 0), fix: "list", row });
  return out;
}
