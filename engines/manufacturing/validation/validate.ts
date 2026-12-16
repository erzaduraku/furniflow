import type { ManufacturingCatalog, ManufacturingIssue, ManufacturingMaterial, ManufacturingPart, ManufacturingSettings } from "../types";

/*
 * Manufacturing validation. Errors block production (status "blocked"); warnings need review; infos document what is
 * intentionally not part of the calculation. Invalid parts are reported, never dropped silently.
 */

const BOARD_CATEGORIES = new Set(["melamine", "mdf", "hdf", "plywood", "solid_wood", "worktop"]);

export function materialIndex(catalog: ManufacturingCatalog) {
  return new Map(catalog.materials.map((m) => [m.id, m]));
}

/** Grain-constrained parts on a directional material keep their length along the sheet length. */
export function canRotate(part: Pick<ManufacturingPart, "grain">, material: ManufacturingMaterial | undefined) {
  return part.grain === "none" || material?.hasGrain === false;
}

export function validateSettings(settings: ManufacturingSettings): ManufacturingIssue[] {
  const issues: ManufacturingIssue[] = [];
  const { kerfMm, trimMm } = settings.cutting;
  if (!(kerfMm >= 0 && kerfMm <= 20)) issues.push({ severity: "error", code: "kerf_invalid", message: `Kerf ${kerfMm} mm is outside 0–20 mm.` });
  if (!(trimMm >= 0 && trimMm <= 100)) issues.push({ severity: "error", code: "trim_invalid", message: `Edge trim ${trimMm} mm is outside 0–100 mm.` });
  if (!(settings.edgeBandingAllowanceMm >= 0)) issues.push({ severity: "error", code: "banding_allowance_invalid", message: "Edge banding allowance must not be negative." });
  return issues;
}

export function validateParts(parts: ManufacturingPart[], catalog: ManufacturingCatalog, settings: ManufacturingSettings): ManufacturingIssue[] {
  const issues: ManufacturingIssue[] = [];
  const materials = materialIndex(catalog);
  const reported = new Set<string>();
  const once = (key: string, issue: ManufacturingIssue) => {
    if (reported.has(key)) return;
    reported.add(key);
    issues.push(issue);
  };
  const { trimMm } = settings.cutting;

  for (const p of parts) {
    const at = `${p.instanceName} – ${p.name}`;
    const ref = { instanceId: p.instanceId, partId: p.id };

    if (!(p.length > 0 && p.width > 0 && p.thickness > 0 && p.cutLength > 0 && p.cutWidth > 0))
      issues.push({ severity: "error", code: "part_dimensions", ...ref, message: `${at}: dimensions must be positive (${p.cutLength} × ${p.cutWidth} × ${p.thickness} mm).` });

    // Board material
    const m = p.materialId ? materials.get(p.materialId) : undefined;
    if (!p.materialId) {
      once(`nomat|${p.instanceId}|${p.materialSlot}`, {
        severity: "error",
        code: "material_missing",
        ...ref,
        message: `${p.instanceName}: no material selected for ${p.materialSlot === "worktop" ? "the countertop" : `the "${p.materialSlot}" slot`}.`,
      });
    } else if (!m) {
      once(`unknown|${p.materialId}`, { severity: "error", code: "material_unknown", materialId: p.materialId, message: `Material "${p.materialId}" does not exist in the material catalog.` });
    } else {
      if (!BOARD_CATEGORIES.has(m.category))
        once(`cat|${m.id}`, { severity: "error", code: "material_not_board", materialId: m.id, message: `${m.name} (${m.category}) is not a board material.` });
      if (m.source === "preview")
        once(`preview|${m.id}`, {
          severity: "error",
          code: "material_preview_only",
          materialId: m.id,
          message: `${m.name} is a preview finish without manufacturing data (thickness, sheet size, product code).`,
        });
      else {
        if (m.thicknessMm === null)
          once(`thk?|${m.id}`, { severity: "error", code: "material_thickness_missing", materialId: m.id, message: `${m.name} has no thickness.` });
        else if (m.thicknessMm !== p.thickness)
          once(`thk|${m.id}|${p.thickness}|${p.instanceId}`, {
            severity: "error",
            code: "thickness_mismatch",
            ...ref,
            materialId: m.id,
            message: `${at}: part is ${p.thickness} mm thick but ${m.name} is ${m.thicknessMm} mm.`,
          });
        if (!m.sheet)
          once(`sheet|${m.id}`, { severity: "error", code: "material_sheet_missing", materialId: m.id, message: `${m.name} has no sheet size; no cutting layout can be made.` });
        else {
          const uL = m.sheet.length - 2 * trimMm;
          const uW = m.sheet.width - 2 * trimMm;
          const fits = p.cutLength <= uL && p.cutWidth <= uW;
          const fitsRotated = p.cutWidth <= uL && p.cutLength <= uW;
          if (!fits && !(fitsRotated && canRotate(p, m)))
            issues.push({
              severity: "error",
              code: fitsRotated ? "grain_prevents_fit" : "part_exceeds_sheet",
              ...ref,
              materialId: m.id,
              message: fitsRotated
                ? `${at}: ${p.cutLength} × ${p.cutWidth} mm only fits ${m.name} rotated, which its grain direction does not allow.`
                : `${at}: ${p.cutLength} × ${p.cutWidth} mm is larger than the usable ${m.name} sheet (${uL} × ${uW} mm).`,
            });
        }
        if (!m.productCode)
          once(`code|${m.id}`, { severity: "warning", code: "material_product_code_missing", materialId: m.id, message: `${m.name} has no product code.` });
      }
    }

    // Edge banding
    for (const e of p.edges) {
      if (!(e.thicknessMm > 0))
        once(`bthk|${p.instanceId}`, { severity: "error", code: "banding_thickness", ...ref, message: `${p.instanceName}: edge banding is configured with ${e.thicknessMm} mm thickness.` });
      if (!e.materialId) {
        once(`bnomat|${p.instanceId}`, { severity: "error", code: "banding_material_missing", ...ref, message: `${p.instanceName}: edges are banded but no edge banding material is selected.` });
        continue;
      }
      const b = materials.get(e.materialId);
      if (!b) once(`unknown|${e.materialId}`, { severity: "error", code: "material_unknown", materialId: e.materialId, message: `Material "${e.materialId}" does not exist in the material catalog.` });
      else if (b.category !== "edge_banding")
        once(`bcat|${b.id}`, { severity: "error", code: "banding_material_category", materialId: b.id, message: `${b.name} is used as edge banding but is a ${b.category} material.` });
      else if (b.thicknessMm !== null && b.thicknessMm !== e.thicknessMm)
        once(`bthkm|${b.id}|${e.thicknessMm}`, {
          severity: "warning",
          code: "banding_thickness_mismatch",
          materialId: b.id,
          message: `Edge banding is configured as ${e.thicknessMm} mm but ${b.name} is ${b.thicknessMm} mm.`,
        });
    }
  }
  return issues;
}

export function statusFor(issues: ManufacturingIssue[]) {
  if (issues.some((i) => i.severity === "error")) return "blocked" as const;
  if (issues.some((i) => i.severity === "warning")) return "review" as const;
  return "ready" as const;
}
