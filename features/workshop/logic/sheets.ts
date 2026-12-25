import { groupKey, type BoardLayout, type ManufacturingResult } from "@/engines/manufacturing";

import { DEFAULT_NEST_OPTIONS, nestSheets, type NestPiece } from "./nest";

/*
 * Sheets of the whole order, one group per board material. Materials with a sheet size in the catalog keep the plan
 * stored with the order (the BOM counts those sheets); the others are nested in the browser on the standard sheet.
 */

export type SheetGroup = {
  key: string;
  materialName: string | null;
  thickness: number;
  kerf: number;
  trim: number;
  /** Null until the browser has nested `pieces`. */
  boards: BoardLayout[] | null;
  pieces: NestPiece[];
  /** True when the catalog has no sheet size and the standard one is used. */
  standard: boolean;
  /** Piece ids that do not fit a sheet. */
  unplaced: string[];
};

export type OrderSheet = { nr: number; group: SheetGroup; board: BoardLayout };

export function buildSheetGroups(result: Pick<ManufacturingResult, "cuttingList" | "cuttingPlans" | "settings">): { groups: SheetGroup[]; hasWorktops: boolean } {
  const plans = new Map(result.cuttingPlans.map((p) => [p.key, p]));
  const groups = new Map<string, SheetGroup & { area: number }>();
  let hasWorktops = false;
  for (const row of result.cuttingList) {
    const key = groupKey(row.materialId, row.thickness);
    const plan = plans.get(key);
    if (!plan && row.partType === "countertop") {
      hasWorktops = true;
      continue;
    }
    const group = groups.get(key) ?? {
      key,
      materialName: row.materialName,
      thickness: row.thickness,
      kerf: (plan?.settings ?? result.settings.cutting).kerfMm,
      trim: (plan?.settings ?? result.settings.cutting).trimMm,
      boards: plan?.boards ?? null,
      pieces: [],
      standard: !plan,
      unplaced: plan?.unplaced.map((u) => u.pieceId) ?? [],
      area: 0,
    };
    group.area += row.cutLength * row.cutWidth * row.quantity;
    if (!plan) for (const id of row.partIds) group.pieces.push({ id, label: id, length: row.cutLength, width: row.cutWidth, canRotate: row.canRotate });
    groups.set(key, group);
  }
  return {
    hasWorktops,
    groups: [...groups.values()]
      .sort((a, b) => b.area - a.area || (a.key < b.key ? -1 : 1))
      .map((g) => ({ key: g.key, materialName: g.materialName, thickness: g.thickness, kerf: g.kerf, trim: g.trim, boards: g.boards, pieces: g.pieces, standard: g.standard, unplaced: g.unplaced })),
  };
}

export function nestGroups(groups: SheetGroup[]): SheetGroup[] {
  return groups.map((g) => {
    if (g.boards) return g;
    const { boards, unplaced } = nestSheets(g.pieces, { ...DEFAULT_NEST_OPTIONS, kerf: g.kerf, trim: g.trim });
    return { ...g, boards, unplaced: unplaced.map((p) => p.id) };
  });
}

/** All sheets of the order, numbered across the materials. */
export function numberSheets(groups: SheetGroup[]): OrderSheet[] {
  return groups.flatMap((group) => (group.boards ?? []).map((board) => ({ group, board }))).map((s, i) => ({ ...s, nr: i + 1 }));
}

export function sheetTotals(group: SheetGroup) {
  const boards = group.boards ?? [];
  const area = boards.reduce((s, b) => s + b.boardAreaM2, 0);
  const waste = boards.reduce((s, b) => s + b.wasteAreaM2, 0);
  return { sheets: boards.length, wasteM2: waste, wastePct: area > 0 ? Math.round((waste / area) * 100) : 0 };
}
