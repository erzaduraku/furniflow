import { ENGINE_VERSION, generateCabinet, resolveMaterial, type CabinetPart, type GeneratedCabinet } from "@/engines/cabinet";

import type { CabinetSource, CountertopSource, ManufacturingIssue, ManufacturingPart } from "../types";

/*
 * Turns stored project data into manufacturing parts. Cabinet parts come from the parametric cabinet engine (the
 * single source of truth for construction and dimensions); nothing here recalculates a cabinet dimension.
 * Countertops are taken as stored by the furniture editor (slab = covered run + overhangs).
 */

export type GeneratedInstance = { source: CabinetSource; cabinet: GeneratedCabinet };

function panelToPart(source: CabinetSource, p: CabinetPart): ManufacturingPart {
  return {
    // Prefix with the furniture item id so duplicated configurations never collide.
    id: `${source.instanceId}:${p.key}`,
    instanceId: source.instanceId,
    instanceName: source.name,
    source: "cabinet",
    type: p.type,
    name: p.name,
    materialSlot: p.materialSlot ?? "body",
    materialId: p.materialId,
    length: p.length,
    width: p.width,
    cutLength: p.cutLength,
    cutWidth: p.cutWidth,
    thickness: p.thickness,
    grain: p.grain,
    edges: p.edges
      .filter((e) => e.band)
      .map((e) => ({
        edge: e.edge,
        position: e.position,
        materialId: e.band!.materialId,
        thicknessMm: e.band!.thickness,
        // Banding covers the finished edge: L edges run along the length, W edges along the width.
        // In an L-shaped board they run along the notch.
        lengthMm: p.notch ? (e.position === "front" ? p.notch.x : p.notch.z) : e.edge.startsWith("L") ? p.length : p.width,
      })),
    notes: p.notes,
  };
}

export function countertopToPart(c: CountertopSource): ManufacturingPart {
  const length = c.lengthMm + c.overhang.left + c.overhang.right;
  const width = c.depthMm + c.overhang.front + c.overhang.back;
  return {
    id: `${c.id}:countertop`,
    instanceId: c.id,
    instanceName: c.name,
    source: "countertop",
    type: "countertop",
    name: "Countertop",
    materialSlot: "worktop",
    materialId: resolveMaterial({ part: "countertop", materialId: c.materialId }, null, c.roomMaterials),
    length,
    width,
    cutLength: length,
    cutWidth: width,
    thickness: c.thicknessMm,
    grain: "length",
    edges: [],
    notes: ["Sink/hob cut-outs, joints and edge finishing are not defined."],
  };
}

export function collectParts(cabinets: CabinetSource[], countertops: CountertopSource[]) {
  const issues: ManufacturingIssue[] = [];
  const instances: GeneratedInstance[] = [];
  const parts: ManufacturingPart[] = [];

  for (const source of cabinets) {
    const result = generateCabinet(source.config, { room: source.roomMaterials });
    if (!result.ok) {
      // Never silently omitted: an invalid cabinet blocks the whole manufacturing result.
      for (const e of result.errors)
        issues.push({ severity: "error", code: "cabinet_invalid", instanceId: source.instanceId, message: `${source.name}: ${e.message}` });
      continue;
    }
    if (source.engineVersion !== ENGINE_VERSION)
      issues.push({
        severity: "warning",
        code: "engine_version_changed",
        instanceId: source.instanceId,
        message: `${source.name} was saved with cabinet engine v${source.engineVersion}; parts were regenerated with v${ENGINE_VERSION}. Check the cabinet in the configurator.`,
      });
    instances.push({ source, cabinet: result.cabinet });
    for (const p of result.cabinet.parts) if (p.kind === "panel") parts.push(panelToPart(source, p));
  }

  for (const c of countertops) parts.push(countertopToPart(c));
  return { instances, parts, issues };
}
