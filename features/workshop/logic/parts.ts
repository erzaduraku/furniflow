import type { CuttingListRow, EdgeBandingGroup, HardwareLine, ManufacturingResult } from "@/engines/manufacturing";
import type { CabinetCategory, EdgeName, EdgePosition } from "@/engines/cabinet";

import { CUT_CORNER } from "@/engines/cabinet/l-corner";

import { cabinetName, hardwareName, PART_NAMES } from "../labels";

/*
 * The workshop's view of the order's manufacturing snapshot. Sizes, quantities and banding are the rows of the cutting
 * list (produced by the cabinet engine), so the numbers on the "Si ta bësh" screens always equal the BOM.
 */

export type PartEdgeBand = { edge: EdgeName; position: EdgePosition; materialId: string | null; thicknessMm: number; lengthMm: number };

export type WorkshopPart = {
  /** Number on the drawing, the table and the label (one per row; identical pieces share it). */
  nr: number;
  /** "K1·3": unique within the order. */
  label: string;
  type: CuttingListRow["partType"];
  name: string;
  /** Saw size in mm; length runs along the grain. */
  length: number;
  width: number;
  thickness: number;
  materialId: string | null;
  materialName: string | null;
  /** True when the decor direction matters: the part must not be turned on the sheet. */
  grainLocked: boolean;
  edges: PartEdgeBand[];
  quantity: number;
  partIds: string[];
  /** What to do on site ("Prite sipas murit"); null when there is nothing special. */
  note: string | null;
};

export type WorkshopComponent = { id: string; code: string; name: string; parts: WorkshopPart[]; pieces: number };

/** Assembly order: the numbers follow it, like in the design (sides, bottom, rails, shelves, back, fronts, drawers). */
const PART_ORDER: CuttingListRow["partType"][] = [
  "side_left",
  "side_right",
  "bottom",
  "top",
  "rail_front",
  "rail_back",
  "divider",
  "partition",
  "shelf",
  "back",
  "door",
  "flap",
  "blind_panel",
  "drawer_front",
  "drawer_side",
  "drawer_box_front",
  "drawer_box_back",
  "drawer_bottom",
  "plinth",
  "filler",
  "filler_batten",
  "end_panel",
  "dishwasher_front",
  "floating_shelf",
  "countertop",
];

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Numbered parts of one cabinet from its cutting-list rows. */
export function buildParts(code: string, rows: CuttingListRow[]): WorkshopPart[] {
  return [...rows]
    .sort(
      (a, b) =>
        PART_ORDER.indexOf(a.partType) - PART_ORDER.indexOf(b.partType) ||
        b.cutLength * b.cutWidth - a.cutLength * a.cutWidth ||
        compareText(a.id, b.id),
    )
    .map((row, i) => ({
      nr: i + 1,
      label: `${code}·${i + 1}`,
      type: row.partType,
      name: PART_NAMES[row.partType as keyof typeof PART_NAMES] ?? row.componentName,
      length: row.cutLength,
      width: row.cutWidth,
      thickness: row.thickness,
      materialId: row.materialId,
      materialName: row.materialName,
      grainLocked: !row.canRotate,
      edges: row.edges.map((e) => ({ edge: e.edge, position: e.position, materialId: e.materialId, thicknessMm: e.thicknessMm, lengthMm: e.lengthMm })),
      quantity: row.quantity,
      partIds: row.partIds,
      // Notes of carcass parts are engine remarks, not instructions for the workshop.
      note: (row.partType === "filler" || row.partType === "floating_shelf" ? row.notes : row.notes.filter((n) => n.startsWith(CUT_CORNER))).join(" · ") || null,
    }));
}

const CODE: Record<CabinetCategory | "countertop" | "filler" | "panel", string> = { base: "K", wall: "W", tall: "T", countertop: "B", filler: "M", panel: "P" };
const RANK = ["K", "W", "T", "B", "M", "P"];
const isFillerRow = ({ partType }: CuttingListRow) => partType === "filler" || partType === "filler_batten";
const isPanelRow = ({ partType }: CuttingListRow) => partType === "end_panel" || partType === "dishwasher_front";

/** Cabinet categories of approved designs (`design_reviews.design_snapshot`), newest first; the newest one wins. */
export function designCategories(designs: unknown[]): Map<string, CabinetCategory> {
  const found = new Map<string, CabinetCategory>();
  for (const design of designs as ({ rooms?: { furniture?: { id: string; category: CabinetCategory }[] }[] } | null)[])
    for (const f of design?.rooms?.flatMap((r) => r.furniture ?? []) ?? []) if (!found.has(f.id)) found.set(f.id, f.category);
  return found;
}

/**
 * Components of the order with stable codes (K = base, W = wall, T = tall, B = worktop, M = filler, P = panel). Only the snapshot's names and
 * ids and the never-changing cabinet category are used, so labels already glued on parts stay valid.
 */
export function buildComponents(result: Pick<ManufacturingResult, "cuttingList">, categories: ReadonlyMap<string, CabinetCategory>): WorkshopComponent[] {
  const byInstance = new Map<string, CuttingListRow[]>();
  for (const row of result.cuttingList) byInstance.set(row.instanceId, [...(byInstance.get(row.instanceId) ?? []), row]);

  const collator = new Intl.Collator("sq", { numeric: true });
  const list = [...byInstance].map(([id, rows]) => ({
    id,
    rows,
    name: rows[0].cabinetName,
    letter: CODE[rows[0].partType === "countertop" ? "countertop" : isFillerRow(rows[0]) ? "filler" : isPanelRow(rows[0]) ? "panel" : (categories.get(id) ?? "base")],
  }));
  list.sort((a, b) => RANK.indexOf(a.letter) - RANK.indexOf(b.letter) || collator.compare(a.name, b.name) || compareText(a.id, b.id));

  const counters = new Map<string, number>();
  return list.map(({ id, name, rows, letter }) => {
    const n = (counters.get(letter) ?? 0) + 1;
    counters.set(letter, n);
    const parts = buildParts(`${letter}${n}`, rows);
    const group = letter === "K" ? "base" : letter === "W" ? "wall" : letter === "T" ? "tall" : null;
    return { id, code: `${letter}${n}`, name: group ? cabinetName(name, group) : name, parts, pieces: parts.reduce((s, p) => s + p.quantity, 0) };
  });
}

/** Part id → label for every piece of the order. */
export function labelIndex(components: WorkshopComponent[]) {
  return new Map(components.flatMap((c) => c.parts.flatMap((p) => p.partIds.map((id) => [id, { part: p, component: c }] as const))));
}

export type BandingTotal = { materialId: string | null; name: string | null; thicknessMm: number; meters: number };

/** Net banding metres of one cabinet per edge type (finished edge lengths, as in the BOM's banding lines). */
export function componentBanding(groups: EdgeBandingGroup[], componentId: string): BandingTotal[] {
  return groups
    .map((g) => ({
      materialId: g.materialId,
      name: g.materialName,
      thicknessMm: g.thicknessMm,
      meters: g.lines.filter((l) => l.instanceId === componentId).reduce((s, l) => s + l.lengthMm, 0) / 1000,
    }))
    .filter((g) => g.meters > 0);
}

export type ComponentHardware = { key: string; category: HardwareLine["category"]; name: string; quantity: number; unit: HardwareLine["unit"] };

export function componentHardware(lines: HardwareLine[], componentId: string): ComponentHardware[] {
  return lines
    .map((l) => ({
      key: l.key,
      category: l.category,
      name: hardwareName(l),
      unit: l.unit,
      quantity: l.sources.filter((s) => s.instanceId === componentId).reduce((s, x) => s + x.quantity, 0),
    }))
    .filter((l) => l.quantity > 0);
}
