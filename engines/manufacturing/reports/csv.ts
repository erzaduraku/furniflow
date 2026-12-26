import type { ManufacturingResult } from "../types";

/*
 * CSV exports of a stored manufacturing result. Each file starts with project/generation metadata rows, a blank line,
 * then the table. Values are quoted when needed (RFC 4180); numbers use a dot as decimal separator.
 */

export const CSV_DOCUMENTS = ["summary", "bom", "cutting-list", "edge-banding", "hardware", "cutting-layouts"] as const;
export type CsvDocument = (typeof CSV_DOCUMENTS)[number];

type Cell = string | number | null | undefined;

const cell = (v: Cell) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const lines = (rows: Cell[][]) => rows.map((r) => r.map(cell).join(",")).join("\r\n");

function table(doc: CsvDocument, r: ManufacturingResult): Cell[][] {
  switch (doc) {
    case "summary":
      return [
        ["Metric", "Value"],
        ["Status", r.status],
        ["Cabinets", r.summary.cabinets],
        ...(r.summary.fillers ? [["Fillers", r.summary.fillers]] : []),
        ["Countertops", r.summary.countertops],
        ["Parts", r.summary.parts],
        ["Board materials", r.summary.boardMaterials],
        ["Sheets", r.summary.sheets],
        ["Net board area (m2)", r.summary.netBoardAreaM2],
        ["Edge banding (m)", r.summary.edgeBandingM],
        ["Hardware items", r.summary.hardwareItems],
        ["Utilization (%)", r.summary.utilizationPct],
        ["Kerf (mm)", r.settings.cutting.kerfMm],
        ["Edge trim (mm)", r.settings.cutting.trimMm],
        [],
        ["Severity", "Code", "Message"],
        ...r.issues.map((i) => [i.severity, i.code, i.message]),
      ];
    case "bom":
      return [
        ["Kind", "Item ID", "Name", "Product code", "Category", "Thickness (mm)", "Quantity", "Unit", "Net area (m2)", "Net length (m)", "Waste (%)", "Required incl. waste", "Used by"],
        ...r.bom.map((b) => [
          b.kind,
          b.itemId,
          b.name,
          b.productCode,
          b.category,
          b.thicknessMm,
          b.quantity,
          b.unit,
          b.netAreaM2,
          b.netLengthM,
          b.wastePct,
          b.requiredWithWaste,
          b.sources.map((s) => `${s.instanceName} (${s.quantity})`).join("; "),
        ]),
      ];
    case "cutting-list":
      return [
        ["Part ID", "Project ID", "Instance ID", "Cabinet", "Component", "Material ID", "Material", "Cut length (mm)", "Cut width (mm)", "Thickness (mm)", "Quantity", "Grain", "Rotation", "Finished length (mm)", "Finished width (mm)", "Edge banding", "Notes"],
        ...r.cuttingList.map((c) => [
          c.id,
          c.projectId,
          c.instanceId,
          c.cabinetName,
          c.componentName,
          c.materialId,
          c.materialName,
          c.cutLength,
          c.cutWidth,
          c.thickness,
          c.quantity,
          c.grain === "length" ? "along length" : "none",
          c.canRotate ? "allowed" : "not allowed",
          c.length,
          c.width,
          c.edges.map((e) => `${e.edge} ${e.position} ${e.thicknessMm}mm`).join("; "),
          c.notes.join(" "),
        ]),
      ];
    case "edge-banding":
      return [
        ["Material ID", "Material", "Thickness (mm)", "Cabinet", "Component", "Part ID", "Edges", "Length (mm)"],
        ...r.edgeBanding.flatMap((g) => [
          ...g.lines.map((l) => [g.materialId, g.materialName, g.thicknessMm, l.cabinetName, l.componentName, l.partId, l.edges, l.lengthMm]),
          [g.materialId, g.materialName, g.thicknessMm, "TOTAL", `${g.edgeCount} edges, net ${g.netLengthM} m + allowance ${g.allowanceM} m`, "", "", g.totalLengthM * 1000],
        ]),
      ];
    case "hardware":
      return [
        ["Category", "Hardware ID", "Name", "Product code", "Quantity", "Unit", "Rule", "Used by"],
        ...r.hardware.map((h) => [h.category, h.hardwareId, h.name, h.productCode, h.quantity, h.unit, h.rule, h.sources.map((s) => `${s.instanceName} (${s.quantity})`).join("; ")]),
      ];
    case "cutting-layouts":
      return [
        ["Material", "Thickness (mm)", "Board", "Part ID", "Part", "X (mm)", "Y (mm)", "Length on sheet (mm)", "Width on sheet (mm)", "Rotated", "Board utilization (%)"],
        ...r.cuttingPlans.flatMap((p) =>
          p.boards.flatMap((b) =>
            b.placements.map((pl) => [p.materialName, p.thicknessMm, b.index + 1, pl.pieceId, pl.label, pl.x, pl.y, pl.sizeX, pl.sizeY, pl.rotated ? "yes" : "no", b.utilizationPct]),
          ),
        ),
      ];
  }
}

export function toCsv(doc: CsvDocument, result: ManufacturingResult, generatedAt: string) {
  const meta: Cell[][] = [
    ["Project", result.project.name],
    ["Project code", result.project.code],
    ["Project ID", result.project.id],
    ["Project version", result.project.version],
    ["Generated", generatedAt],
    ["Calculation version", result.calculationVersion],
    ["Status", result.status],
    [],
  ];
  return lines([...meta, ...table(doc, result)]) + "\r\n";
}
