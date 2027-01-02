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

function table(doc: CsvDocument, r: ManufacturingResult, code: (value: string) => string): Cell[][] {
  switch (doc) {
    case "summary":
      return [
        ["Treguesi", "Vlera"],
        ["Statusi", code(r.status)],
        ["Kutitë", r.summary.cabinets],
        ...(r.summary.fillers ? [["Mbushësit", r.summary.fillers]] : []),
        ...(r.summary.panels ? [["Panelet dhe frontet e pajisjeve", r.summary.panels]] : []),
        ["Banakët", r.summary.countertops],
        ["Pjesët", r.summary.parts],
        ["Materialet e pllakave", r.summary.boardMaterials],
        ["Pllakat", r.summary.sheets],
        ["Sipërfaqja neto e pllakave (m2)", r.summary.netBoardAreaM2],
        ["Kantimi (m)", r.summary.edgeBandingM],
        ["Hekurishtet", r.summary.hardwareItems],
        ["Shfrytëzimi (%)", r.summary.utilizationPct],
        ["Trashësia e sharrës (mm)", r.settings.cutting.kerfMm],
        ["Prerja e buzëve (mm)", r.settings.cutting.trimMm],
        [],
        ["Lloji", "Kodi", "Mesazhi"],
        ...r.issues.map((i) => [code(i.severity), i.code, i.message]),
      ];
    case "bom":
      return [
        ["Lloji", "ID e artikullit", "Emri", "Kodi i produktit", "Kategoria", "Trashësia (mm)", "Sasia", "Njësia", "Sipërfaqja neto (m2)", "Gjatësia neto (m)", "Mbetja (%)", "Sasia me mbetje", "Përdoret te"],
        ...r.bom.map((b) => [
          code(b.kind),
          b.itemId,
          b.name,
          b.productCode,
          code(b.category),
          b.thicknessMm,
          b.quantity,
          code(b.unit),
          b.netAreaM2,
          b.netLengthM,
          b.wastePct,
          b.requiredWithWaste,
          b.sources.map((s) => `${s.instanceName} (${s.quantity})`).join("; "),
        ]),
      ];
    case "cutting-list":
      return [
        ["ID e pjesës", "ID e projektit", "ID e kutisë", "Kutia", "Pjesa", "ID e materialit", "Materiali", "Gjatësia e prerjes (mm)", "Gjerësia e prerjes (mm)", "Trashësia (mm)", "Sasia", "Fija", "Rrotullimi", "Gjatësia e gatshme (mm)", "Gjerësia e gatshme (mm)", "Kantimi", "Shënime"],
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
          c.grain === "length" ? "për së gjati" : "pa fije",
          c.canRotate ? "lejohet" : "nuk lejohet",
          c.length,
          c.width,
          c.edges.map((e) => `${e.edge} ${code(e.position)} ${e.thicknessMm}mm`).join("; "),
          c.notes.join(" "),
        ]),
      ];
    case "edge-banding":
      return [
        ["ID e materialit", "Materiali", "Trashësia (mm)", "Kutia", "Pjesa", "ID e pjesës", "Buzët", "Gjatësia (mm)"],
        ...r.edgeBanding.flatMap((g) => [
          ...g.lines.map((l) => [g.materialId, g.materialName, g.thicknessMm, l.cabinetName, l.componentName, l.partId, l.edges, l.lengthMm]),
          [g.materialId, g.materialName, g.thicknessMm, "TOTALI", `${g.edgeCount} buzë, neto ${g.netLengthM} m + shtesa ${g.allowanceM} m`, "", "", g.totalLengthM * 1000],
        ]),
      ];
    case "hardware":
      return [
        ["Kategoria", "ID e hekurishtes", "Emri", "Kodi i produktit", "Sasia", "Njësia", "Rregulli", "Përdoret te"],
        ...r.hardware.map((h) => [code(h.category), h.hardwareId, h.name, h.productCode, h.quantity, code(h.unit), h.rule, h.sources.map((s) => `${s.instanceName} (${s.quantity})`).join("; ")]),
      ];
    case "cutting-layouts":
      return [
        ["Materiali", "Trashësia (mm)", "Pllaka", "ID e pjesës", "Pjesa", "X (mm)", "Y (mm)", "Gjatësia në pllakë (mm)", "Gjerësia në pllakë (mm)", "E rrotulluar", "Shfrytëzimi i pllakës (%)"],
        ...r.cuttingPlans.flatMap((p) =>
          p.boards.flatMap((b) =>
            b.placements.map((pl) => [p.materialName, p.thicknessMm, b.index + 1, pl.pieceId, pl.label, pl.x, pl.y, pl.sizeX, pl.sizeY, pl.rotated ? "po" : "jo", b.utilizationPct]),
          ),
        ),
      ];
  }
}

/** `code` turns stored codes (status, category, unit, edge position …) into display text. */
export function toCsv(doc: CsvDocument, result: ManufacturingResult, generatedAt: string, code: (value: string) => string = (value) => value) {
  const meta: Cell[][] = [
    ["Projekti", result.project.name],
    ["Kodi i projektit", result.project.code],
    ["ID e projektit", result.project.id],
    ["Versioni i projektit", result.project.version],
    ["Krijuar më", generatedAt],
    ["Versioni i llogaritjes", result.calculationVersion],
    ["Statusi", code(result.status)],
    [],
  ];
  return lines([...meta, ...table(doc, result, code)]) + "\r\n";
}
