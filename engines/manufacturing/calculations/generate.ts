import { ENGINE_VERSION, HINGE_RULES, isFiller, isPanel } from "@/engines/cabinet";

import { buildBom, buildCuttingList } from "../bom/bom";
import { buildCuttingPlans } from "../cutting/plans";
import { calculateEdgeBanding } from "../edging/edging";
import { calculateHardware } from "../hardware/hardware";
import type { ManufacturingInput, ManufacturingIssue, ManufacturingResult, ManufacturingSettings } from "../types";
import { statusFor, validateParts, validateSettings } from "../validation/validate";
import { hashString, stableStringify } from "./hash";
import { collectParts } from "./parts";

/** Bump when any manufacturing calculation changes its output for the same input: stored results become outdated. */
export const CALCULATION_VERSION = 1;

/** Defaults shown and editable before generation. Hinge rules come from the cabinet engine (single source). */
export const DEFAULT_MANUFACTURING_SETTINGS: ManufacturingSettings = {
  cutting: { kerfMm: 4, trimMm: 10 },
  edgeBandingAllowanceMm: 0,
  hardware: {
    hinges: HINGE_RULES,
    runnerPairsPerDrawer: 1,
    liftSetsPerFlap: 1,
    pulloutCabinetTypes: ["base_pullout"],
    shelfSupports: null,
    perCabinet: [],
  },
};

/** Everything that can change a result, including calculation and engine versions. */
export function manufacturingInputHash(input: ManufacturingInput) {
  return hashString(
    stableStringify({
      calculationVersion: CALCULATION_VERSION,
      engineVersion: ENGINE_VERSION,
      projectId: input.project.id,
      cabinets: [...input.cabinets].sort((a, b) => (a.instanceId < b.instanceId ? -1 : 1)),
      countertops: [...input.countertops].sort((a, b) => (a.id < b.id ? -1 : 1)),
      materials: [...input.catalog.materials].sort((a, b) => (a.id < b.id ? -1 : 1)),
      hardware: [...input.catalog.hardware].sort((a, b) => (a.id < b.id ? -1 : 1)),
      settings: input.settings,
      ...(input.priceList ? { priceList: [...input.priceList].sort((a, b) => (a.code < b.code ? -1 : 1)) } : {}),
    }),
  );
}

const sortIssues = (issues: ManufacturingIssue[]) => {
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return issues.map((i, n) => ({ i, n })).sort((a, b) => rank[a.i.severity] - rank[b.i.severity] || a.n - b.n).map(({ i }) => i);
};

/**
 * Pure and deterministic: the same input always yields the same result. Cabinets and countertops are processed in id
 * order so the order rows were loaded in does not matter.
 */
export function generateManufacturing(input: ManufacturingInput): ManufacturingResult {
  const cabinets = [...input.cabinets].sort((a, b) => (a.instanceId < b.instanceId ? -1 : 1));
  const countertops = [...input.countertops].sort((a, b) => (a.id < b.id ? -1 : 1));
  const { settings, catalog } = input;

  const issues: ManufacturingIssue[] = [...validateSettings(settings)];
  if (!cabinets.length && !countertops.length) issues.push({ severity: "error", code: "project_empty", message: "The project has no cabinets or countertops." });

  const collected = collectParts(cabinets, countertops);
  issues.push(...collected.issues, ...validateParts(collected.parts, catalog, settings));

  const settingsValid = !issues.some((i) => i.code.endsWith("_invalid"));
  const cuttingPlans = settingsValid ? buildCuttingPlans(collected.parts, catalog, settings.cutting) : [];
  for (const plan of cuttingPlans)
    for (const u of plan.unplaced)
      issues.push({ severity: "error", code: "part_unplaced", partId: u.pieceId, materialId: plan.materialId, message: `${u.label}: not placed on ${plan.materialName}. ${u.reason}` });

  const edgeBanding = calculateEdgeBanding(collected.parts, catalog, settings.edgeBandingAllowanceMm);
  const hw = calculateHardware(collected.instances, catalog, settings.hardware, input.priceList);
  issues.push(...hw.issues);

  const notes = new Set(collected.instances.flatMap((i) => i.cabinet.notes));
  for (const note of [...notes].sort()) issues.push({ severity: "info", code: "engine_note", message: note });

  const cuttingList = buildCuttingList(collected.parts, catalog, input.project.id);
  const bom = buildBom(collected.parts, cuttingPlans, edgeBanding, hw.lines, catalog);
  const sorted = sortIssues(issues);

  const boardArea = cuttingPlans.reduce((s, p) => s + p.boardAreaM2, 0);
  const usedArea = cuttingPlans.reduce((s, p) => s + p.usedAreaM2, 0);
  const panels = collected.instances.filter((i) => isPanel(i.cabinet.config)).length;
  const fillers = collected.instances.filter((i) => isFiller(i.cabinet.config)).length - panels;
  const count = (sev: string) => sorted.filter((i) => i.severity === sev).length;

  return {
    calculationVersion: CALCULATION_VERSION,
    engineVersion: ENGINE_VERSION,
    inputHash: manufacturingInputHash(input),
    project: input.project,
    settings,
    status: statusFor(sorted),
    summary: {
      cabinets: collected.instances.length - fillers - panels,
      ...(fillers ? { fillers } : {}),
      ...(panels ? { panels } : {}),
      countertops: countertops.length,
      parts: collected.parts.length,
      boardMaterials: bom.filter((b) => b.kind === "board").length,
      sheets: cuttingPlans.reduce((s, p) => s + p.boards.length, 0),
      netBoardAreaM2: Math.round(bom.reduce((s, b) => s + (b.netAreaM2 ?? 0), 0) * 1000) / 1000,
      edgeBandingM: Math.round(edgeBanding.reduce((s, g) => s + g.totalLengthM, 0) * 1000) / 1000,
      hardwareItems: hw.lines.reduce((s, l) => s + (l.unit === "m" ? 0 : l.quantity), 0),
      utilizationPct: boardArea > 0 ? Math.round((usedArea / boardArea) * 1000) / 10 : null,
      errors: count("error"),
      warnings: count("warning"),
      infos: count("info"),
    },
    parts: collected.parts,
    cuttingList,
    bom,
    edgeBanding,
    hardware: hw.lines,
    cuttingPlans,
    issues: sorted,
  };
}
