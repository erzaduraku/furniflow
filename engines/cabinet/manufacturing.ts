import type { CabinetPart, GeneratedCabinet, HardwareSlot, MaterialSlot } from "./types";

/*
 * Manufacturing-oriented views of the generated parts: a grouped part list (input for future cutting lists) and
 * material quantities. No prices, no nesting, no machining: these are calculated sizes, not production data.
 */

export type PartListRow = {
  /** Same key for identical parts (material, cut size, thickness, grain, banding). */
  key: string;
  name: string;
  materialSlot: MaterialSlot;
  materialId: string | null;
  length: number;
  width: number;
  cutLength: number;
  cutWidth: number;
  thickness: number;
  quantity: number;
  grain: CabinetPart["grain"];
  /** Banded edges as "L1, W1, …" with their physical position. */
  edges: string;
  partIds: string[];
  notes: string[];
};

function edgeSummary(part: CabinetPart) {
  return part.edges
    .filter((e) => e.band)
    .map((e) => `${e.edge} (${e.position})`)
    .join(", ");
}

export function partList(cabinet: GeneratedCabinet): PartListRow[] {
  const rows = new Map<string, PartListRow>();
  for (const p of cabinet.parts) {
    if (p.kind !== "panel" || !p.materialSlot) continue;
    const edges = edgeSummary(p);
    const key = [p.type, p.materialSlot, p.materialId ?? "-", p.cutLength, p.cutWidth, p.thickness, p.grain, edges].join("|");
    const row = rows.get(key);
    if (row) {
      row.quantity += 1;
      row.partIds.push(p.id);
      for (const n of p.notes) if (!row.notes.includes(n)) row.notes.push(n);
    } else {
      rows.set(key, {
        key,
        name: p.name,
        materialSlot: p.materialSlot,
        materialId: p.materialId,
        length: p.length,
        width: p.width,
        cutLength: p.cutLength,
        cutWidth: p.cutWidth,
        thickness: p.thickness,
        quantity: 1,
        grain: p.grain,
        edges,
        partIds: [p.id],
        notes: [...p.notes],
      });
    }
  }
  return [...rows.values()];
}

export type MaterialQuantity = { materialSlot: MaterialSlot; materialId: string | null; thickness: number; areaM2: number; parts: number };
export type BandingQuantity = { materialId: string | null; thickness: number; lengthM: number };
export type HardwareQuantity = { hardwareSlot: HardwareSlot; hardwareId: string | null; count: number };

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Net board area (finished sizes), banding length and hardware counts. Waste and offcuts are not included. */
export function materialQuantities(cabinet: GeneratedCabinet) {
  const boards = new Map<string, MaterialQuantity>();
  const banding = new Map<string, BandingQuantity>();
  const hardware = new Map<string, HardwareQuantity>();

  for (const p of cabinet.parts) {
    if (p.kind === "hardware" && p.hardwareSlot) {
      const k = `${p.hardwareSlot}|${p.hardwareId ?? "-"}`;
      const h = hardware.get(k) ?? { hardwareSlot: p.hardwareSlot, hardwareId: p.hardwareId, count: 0 };
      h.count += 1;
      hardware.set(k, h);
      continue;
    }
    if (!p.materialSlot) continue;
    const k = `${p.materialSlot}|${p.materialId ?? "-"}|${p.thickness}`;
    const b = boards.get(k) ?? { materialSlot: p.materialSlot, materialId: p.materialId, thickness: p.thickness, areaM2: 0, parts: 0 };
    b.areaM2 = round3(b.areaM2 + (p.length * p.width) / 1e6);
    b.parts += 1;
    boards.set(k, b);
    for (const e of p.edges) {
      if (!e.band) continue;
      const len = e.edge.startsWith("L") ? p.length : p.width;
      const bk = `${e.band.materialId ?? "-"}|${e.band.thickness}`;
      const q = banding.get(bk) ?? { materialId: e.band.materialId, thickness: e.band.thickness, lengthM: 0 };
      q.lengthM = round3(q.lengthM + len / 1000);
      banding.set(bk, q);
    }
  }
  return { boards: [...boards.values()], banding: [...banding.values()], hardware: [...hardware.values()] };
}
