import type { ManufacturingResult } from "@/engines/manufacturing";

import { labelIndex, type WorkshopComponent } from "../logic/parts";
import { buildSheetGroups } from "../logic/sheets";
import type { PieceLabel } from "./cutting-plan";

/** Serializable input of the cutting plan (screen and print). */
export function planData(result: ManufacturingResult, components: WorkshopComponent[]) {
  const labels: PieceLabel[] = [...labelIndex(components)].map(([id, { part, component }]) => [id, part.label, component.code, part.edges.map(({ edge }) => ({ edge }))]);
  const banding = result.edgeBanding.map((g) => ({ name: g.materialName, thicknessMm: g.thicknessMm, meters: g.totalLengthM }));
  return { ...buildSheetGroups(result), labels, banding };
}
