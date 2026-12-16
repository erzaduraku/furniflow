import { groupKey } from "../cutting/plans";
import type {
  BomItem,
  BomSource,
  CuttingListRow,
  CuttingPlan,
  EdgeBandingGroup,
  HardwareLine,
  ManufacturingCatalog,
  ManufacturingPart,
} from "../types";
import { canRotate, materialIndex } from "../validation/validate";

const round3 = (v: number) => Math.round(v * 1000) / 1000;

function addSource(sources: BomSource[], instanceId: string, instanceName: string, quantity: number, partIds: string[]) {
  const s = sources.find((x) => x.instanceId === instanceId);
  if (s) {
    s.quantity += quantity;
    s.partIds.push(...partIds);
  } else sources.push({ instanceId, instanceName, quantity, partIds: [...partIds] });
}

/**
 * Cutting list: identical parts of one furniture instance (same type, material, cut size, thickness, grain and banded
 * edges) become one row with a quantity; every row keeps the ids of its parts. Rows are sorted by material group, then
 * instance, then size, so compatible parts are listed together.
 */
export function buildCuttingList(parts: ManufacturingPart[], catalog: ManufacturingCatalog, projectId: string): CuttingListRow[] {
  const materials = materialIndex(catalog);
  const rows = new Map<string, CuttingListRow>();
  for (const p of [...parts].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const edges = p.edges.map((e) => `${e.edge}:${e.materialId ?? "-"}:${e.thicknessMm}`).join(",");
    const key = [p.instanceId, p.type, p.materialId ?? "-", p.cutLength, p.cutWidth, p.thickness, p.grain, edges].join("|");
    const row = rows.get(key);
    if (row) {
      row.quantity += 1;
      row.partIds.push(p.id);
      for (const n of p.notes) if (!row.notes.includes(n)) row.notes.push(n);
      continue;
    }
    const m = p.materialId ? materials.get(p.materialId) : undefined;
    rows.set(key, {
      id: p.id,
      projectId,
      instanceId: p.instanceId,
      cabinetName: p.instanceName,
      componentName: p.name,
      partType: p.type,
      materialId: p.materialId,
      materialName: m?.name ?? null,
      cutLength: p.cutLength,
      cutWidth: p.cutWidth,
      length: p.length,
      width: p.width,
      thickness: p.thickness,
      quantity: 1,
      grain: p.grain,
      canRotate: canRotate(p, m),
      edges: p.edges,
      partIds: [p.id],
      notes: [...p.notes],
    });
  }
  return [...rows.values()].sort(
    (a, b) =>
      (groupKey(a.materialId, a.thickness) < groupKey(b.materialId, b.thickness) ? -1 : groupKey(a.materialId, a.thickness) > groupKey(b.materialId, b.thickness) ? 1 : 0) ||
      (a.cabinetName < b.cabinetName ? -1 : a.cabinetName > b.cabinetName ? 1 : 0) ||
      b.cutLength - a.cutLength ||
      b.cutWidth - a.cutWidth ||
      (a.id < b.id ? -1 : 1),
  );
}

/** Aggregated Bill of Materials: boards per material and thickness, edge banding per material, hardware per product. */
export function buildBom(
  parts: ManufacturingPart[],
  plans: CuttingPlan[],
  edging: EdgeBandingGroup[],
  hardware: HardwareLine[],
  catalog: ManufacturingCatalog,
): BomItem[] {
  const materials = materialIndex(catalog);
  const boards = new Map<string, BomItem & { netMm2: number }>();

  for (const p of parts) {
    const key = groupKey(p.materialId, p.thickness);
    const m = p.materialId ? materials.get(p.materialId) : undefined;
    const item =
      boards.get(key) ??
      ({
        key: `board|${key}`,
        kind: "board",
        itemId: p.materialId,
        name: m?.name ?? (p.materialId ? `Unknown material ${p.materialId}` : `No material (${p.materialSlot})`),
        productCode: m?.productCode ?? null,
        category: m?.category ?? "unknown",
        thicknessMm: p.thickness,
        quantity: 0,
        unit: "m2",
        netAreaM2: 0,
        netLengthM: null,
        wastePct: m?.wastePct ?? null,
        requiredWithWaste: 0,
        sources: [],
        netMm2: 0,
      } satisfies BomItem & { netMm2: number });
    item.netMm2 += p.cutLength * p.cutWidth;
    addSource(item.sources, p.instanceId, p.instanceName, 1, [p.id]);
    boards.set(key, item);
  }

  const boardItems = [...boards.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, { netMm2, ...item }]) => {
      const net = round3(netMm2 / 1e6);
      const withWaste = round3(net * (1 + (item.wastePct ?? 0) / 100));
      const plan = plans.find((pl) => pl.key === key);
      return {
        ...item,
        netAreaM2: net,
        requiredWithWaste: withWaste,
        // A cutting layout gives whole sheets; without one the requirement stays an area.
        ...(plan ? { quantity: plan.boards.length, unit: "sheet" as const } : { quantity: withWaste, unit: "m2" as const }),
      };
    });

  const bandingItems: BomItem[] = edging.map((g) => {
    const m = g.materialId ? materials.get(g.materialId) : undefined;
    const sources: BomSource[] = [];
    for (const l of g.lines) addSource(sources, l.instanceId, l.cabinetName, 1, [l.partId]);
    return {
      key: `banding|${g.materialId ?? "-"}|${g.thicknessMm}`,
      kind: "edge_banding",
      itemId: g.materialId,
      name: m?.name ?? (g.materialId ? `Unknown banding ${g.materialId}` : "Edge banding (not selected)"),
      productCode: m?.productCode ?? null,
      category: "edge_banding",
      thicknessMm: g.thicknessMm,
      quantity: g.requiredWithWasteM,
      unit: "m",
      netAreaM2: null,
      netLengthM: g.totalLengthM,
      wastePct: g.wastePct,
      requiredWithWaste: g.requiredWithWasteM,
      sources,
    };
  });

  const hw = new Map<string, BomItem>();
  for (const line of hardware) {
    const key = `hardware|${line.category}|${line.hardwareId ?? "-"}|${line.unit}`;
    const item =
      hw.get(key) ??
      ({
        key,
        kind: "hardware",
        itemId: line.hardwareId,
        name: line.name,
        productCode: line.productCode,
        category: line.category,
        thicknessMm: null,
        quantity: 0,
        unit: line.unit,
        netAreaM2: null,
        netLengthM: null,
        wastePct: null,
        requiredWithWaste: null,
        sources: [],
      } satisfies BomItem);
    item.quantity += line.quantity;
    for (const s of line.sources) addSource(item.sources, s.instanceId, s.instanceName, s.quantity, s.partIds);
    hw.set(key, item);
  }

  return [...boardItems, ...bandingItems, ...[...hw.values()].sort((a, b) => (a.key < b.key ? -1 : 1))];
}
