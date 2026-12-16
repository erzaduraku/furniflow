import type { EdgeBandingGroup, ManufacturingCatalog, ManufacturingPart } from "../types";
import { materialIndex } from "../validation/validate";

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Edge banding per material and thickness. Only edges the cabinet engine marked as banded are counted; each edge is
 * the finished edge length plus the configured per-edge allowance. Waste % comes from the banding material.
 */
export function calculateEdgeBanding(parts: ManufacturingPart[], catalog: ManufacturingCatalog, allowanceMm: number): EdgeBandingGroup[] {
  const materials = materialIndex(catalog);
  const groups = new Map<string, EdgeBandingGroup & { netMm: number }>();

  for (const p of parts) {
    // Edges of one part grouped by banding material/thickness, so each part gives one line per group.
    const perGroup = new Map<string, typeof p.edges>();
    for (const e of p.edges) {
      const key = `${e.materialId ?? "-"}|${e.thicknessMm}`;
      perGroup.set(key, [...(perGroup.get(key) ?? []), e]);
    }
    for (const [key, edges] of perGroup) {
      const first = edges[0];
      const m = first.materialId ? materials.get(first.materialId) : undefined;
      const g =
        groups.get(key) ??
        ({
          materialId: first.materialId,
          materialName: m?.name ?? null,
          thicknessMm: first.thicknessMm,
          edgeCount: 0,
          netLengthM: 0,
          allowanceM: 0,
          totalLengthM: 0,
          wastePct: m?.wastePct ?? null,
          requiredWithWasteM: 0,
          lines: [],
          netMm: 0,
        } satisfies EdgeBandingGroup & { netMm: number });
      const len = edges.reduce((s, e) => s + e.lengthMm, 0);
      g.edgeCount += edges.length;
      g.netMm += len;
      g.lines.push({
        instanceId: p.instanceId,
        cabinetName: p.instanceName,
        partId: p.id,
        componentName: p.name,
        edges: edges.map((e) => `${e.edge} (${e.position})`).join(", "),
        lengthMm: len,
      });
      groups.set(key, g);
    }
  }

  return [...groups.keys()].sort().map((key) => {
    const { netMm, ...g } = groups.get(key)!;
    const allowanceMm_ = g.edgeCount * allowanceMm;
    const total = (netMm + allowanceMm_) / 1000;
    return {
      ...g,
      netLengthM: round3(netMm / 1000),
      allowanceM: round3(allowanceMm_ / 1000),
      totalLengthM: round3(total),
      requiredWithWasteM: round3(total * (1 + (g.wastePct ?? 0) / 100)),
    };
  });
}
