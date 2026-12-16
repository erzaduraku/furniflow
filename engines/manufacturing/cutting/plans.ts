import type { CutPiece, CuttingPlan, CuttingSettings, ManufacturingCatalog, ManufacturingPart } from "../types";
import { canRotate, materialIndex } from "../validation/validate";
import { optimizeCutting } from "./optimizer";

const round3 = (v: number) => Math.round(v * 1000) / 1000;
const round1 = (v: number) => Math.round(v * 10) / 10;

export const groupKey = (materialId: string | null, thickness: number) => `${materialId ?? "-"}|${thickness}`;

/**
 * One cutting plan per compatible group (same material and thickness). Groups without a usable material (missing,
 * unknown, preview-only, wrong thickness or no sheet size) get no plan; validation reports why.
 */
export function buildCuttingPlans(parts: ManufacturingPart[], catalog: ManufacturingCatalog, settings: CuttingSettings): CuttingPlan[] {
  const materials = materialIndex(catalog);
  const groups = new Map<string, ManufacturingPart[]>();
  for (const p of parts) {
    const key = groupKey(p.materialId, p.thickness);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }

  const plans: CuttingPlan[] = [];
  for (const key of [...groups.keys()].sort()) {
    const groupParts = groups.get(key)!;
    const m = groupParts[0].materialId ? materials.get(groupParts[0].materialId) : undefined;
    if (!m || m.source !== "database" || !m.sheet || m.thicknessMm !== groupParts[0].thickness) continue;

    const pieces: CutPiece[] = groupParts.map((p) => ({
      id: p.id,
      label: `${p.instanceName} – ${p.name}`,
      length: p.cutLength,
      width: p.cutWidth,
      canRotate: canRotate(p, m),
    }));
    const { boards, unplaced } = optimizeCutting(pieces, m.sheet, settings);
    const used = boards.reduce((s, b) => s + b.usedAreaM2, 0);
    const area = boards.reduce((s, b) => s + b.boardAreaM2, 0);
    const warnings: string[] = [];
    if (unplaced.length) warnings.push(`${unplaced.length} part(s) could not be placed.`);
    const last = boards.at(-1);
    if (last && boards.length > 1 && last.utilizationPct < 25)
      warnings.push(`The last sheet is only ${last.utilizationPct}% used; consider an offcut or a smaller sheet.`);

    plans.push({
      key,
      materialId: m.id,
      materialName: m.name,
      thicknessMm: m.thicknessMm,
      sheet: m.sheet,
      settings,
      boards,
      unplaced: unplaced.map((u) => ({ pieceId: u.piece.id, label: u.piece.label, length: u.piece.length, width: u.piece.width, reason: u.reason })),
      usedAreaM2: round3(used),
      boardAreaM2: round3(area),
      wasteAreaM2: round3(area - used),
      utilizationPct: area > 0 ? round1((used / area) * 100) : 0,
      warnings,
    });
  }
  return plans;
}
