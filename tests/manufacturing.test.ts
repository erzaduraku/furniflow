import { describe, expect, it } from "vitest";

import { createDefaultConfig, generateCabinet, type CabinetConfig, type CabinetTypeId } from "@/engines/cabinet";
import {
  DEFAULT_MANUFACTURING_SETTINGS,
  buildBom,
  buildCuttingList,
  calculateEdgeBanding,
  collectParts,
  generateManufacturing,
  hingesFor,
  manufacturingInputHash,
  optimizeCutting,
  toCsv,
  verifyLayout,
  type CutPiece,
  type ManufacturingCatalog,
  type ManufacturingInput,
  type ManufacturingMaterial,
  type ManufacturingPart,
  type ManufacturingSettings,
} from "@/engines/manufacturing";

// ---------------------------------------------------------------------------- fixtures

const board = (id: string, thicknessMm: number, extra: Partial<ManufacturingMaterial> = {}): ManufacturingMaterial => ({
  id,
  name: id,
  productCode: `PC-${id}`,
  category: "melamine",
  thicknessMm,
  sheet: { length: 2800, width: 2070 },
  hasGrain: false,
  wastePct: 10,
  source: "database",
  ...extra,
});

const CATALOG: ManufacturingCatalog = {
  materials: [
    board("body-18", 18),
    board("front-oak-18", 18, { hasGrain: true }),
    board("back-8", 8, { category: "hdf" }),
    board("box-16", 16),
    board("bottom-8", 8, { category: "hdf" }),
    board("worktop-38", 38, { category: "worktop", sheet: { length: 4100, width: 650 }, hasGrain: true }),
    { id: "abs-1", name: "ABS 1 mm", productCode: "ABS1", category: "edge_banding", thicknessMm: 1, sheet: null, hasGrain: false, wastePct: 5, source: "database" },
  ],
  hardware: [
    { id: "hinge-110", name: "Hinge 110°", productCode: "H110", category: "hinge", unit: "pcs" },
    { id: "runner-std", name: "Runner", productCode: "R1", category: "runner", unit: "pair" },
    { id: "bar-160", name: "Bar handle 160", productCode: "B160", category: "handle", unit: "pcs" },
    { id: "leg-100", name: "Leg", productCode: "L100", category: "legs", unit: "pcs" },
    { id: "lift-a", name: "Lift", productCode: "LA", category: "lift", unit: "set" },
    { id: "pull-a", name: "Pull-out", productCode: "PA", category: "pullout", unit: "set" },
  ],
};

function cabinet(type: CabinetTypeId, id: string, patch: Partial<CabinetConfig> = {}): CabinetConfig {
  const c = createDefaultConfig(type, id);
  return {
    ...c,
    materials: { ...c.materials, body: "body-18", front: "front-oak-18", back: "back-8", shelf: null, drawerBox: "box-16", drawerBottom: "bottom-8", edgeBanding: "abs-1" },
    hardware: { hinge: "hinge-110", runner: "runner-std", handle: "bar-160", legs: "leg-100", lift: "lift-a", pullout: "pull-a" },
    ...patch,
  };
}

function input(configs: CabinetConfig[], extra: Partial<ManufacturingInput> = {}): ManufacturingInput {
  return {
    project: { id: "p-1", name: "Kitchen", code: "P26-0001", version: 3 },
    cabinets: configs.map((config) => ({ instanceId: config.id, name: `Cabinet ${config.id}`, config, engineVersion: 1 })),
    countertops: [],
    catalog: CATALOG,
    settings: DEFAULT_MANUFACTURING_SETTINGS,
    ...extra,
  };
}

const NO_CUT = { kerfMm: 0, trimMm: 0 };
const piece = (id: string, length: number, width: number, canRotate = true): CutPiece => ({ id, label: id, length, width, canRotate });
const pieceMap = (pieces: CutPiece[]) => new Map(pieces.map((p) => [p.id, p]));

// ---------------------------------------------------------------------------- cutting optimizer

describe("cutting optimizer", () => {
  it("fills a sheet exactly without kerf or trim (100 % utilization)", () => {
    const r = optimizeCutting([piece("a", 500, 500), piece("b", 500, 500)], { length: 1000, width: 500 }, NO_CUT);
    expect(r.boards).toHaveLength(1);
    expect(r.boards[0].utilizationPct).toBe(100);
    expect(r.boards[0].wasteAreaM2).toBe(0);
  });

  it("calculates waste and utilization", () => {
    const r = optimizeCutting([piece("a", 500, 500)], { length: 1000, width: 500 }, NO_CUT);
    expect(r.boards[0]).toMatchObject({ boardAreaM2: 0.5, usedAreaM2: 0.25, wasteAreaM2: 0.25, utilizationPct: 50 });
  });

  it("keeps one kerf between parts", () => {
    const two = [piece("a", 500, 500, false), piece("b", 500, 500, false)];
    expect(optimizeCutting(two, { length: 1004, width: 500 }, { kerfMm: 4, trimMm: 0 }).boards).toHaveLength(1);
    const r = optimizeCutting(two, { length: 1003, width: 500 }, { kerfMm: 4, trimMm: 0 });
    expect(r.boards).toHaveLength(2);
    const [b] = optimizeCutting(two, { length: 1004, width: 500 }, { kerfMm: 4, trimMm: 0 }).boards;
    expect(b.placements.map((p) => p.x).sort((x, y) => x - y)).toEqual([0, 504]);
  });

  it("respects the edge trim", () => {
    const sheet = { length: 1020, width: 520 };
    const fits = optimizeCutting([piece("a", 1000, 500)], sheet, { kerfMm: 4, trimMm: 10 });
    expect(fits.boards[0].placements[0]).toMatchObject({ x: 10, y: 10 });
    const tooBig = optimizeCutting([piece("a", 1001, 500, false)], sheet, { kerfMm: 4, trimMm: 10 });
    expect(tooBig.boards).toHaveLength(0);
    expect(tooBig.unplaced[0].reason).toMatch(/1000 × 500/);
  });

  it("never rotates grain-restricted parts and rotates free parts when needed", () => {
    const sheet = { length: 1000, width: 600 };
    const restricted = optimizeCutting([piece("door", 500, 900, false)], sheet, NO_CUT);
    expect(restricted.boards).toHaveLength(0);
    expect(restricted.unplaced[0].reason).toMatch(/grain/);
    const free = optimizeCutting([piece("back", 500, 900, true)], sheet, NO_CUT);
    expect(free.boards[0].placements[0]).toMatchObject({ rotated: true, sizeX: 900, sizeY: 500 });
  });

  it("produces valid, non-overlapping layouts for a mixed set", () => {
    const pieces = Array.from({ length: 60 }, (_, i) => piece(`p${String(i).padStart(2, "0")}`, 200 + ((i * 137) % 900), 100 + ((i * 89) % 500), i % 3 !== 0));
    const settings = { kerfMm: 4, trimMm: 10 };
    const r = optimizeCutting(pieces, { length: 2800, width: 2070 }, settings);
    expect(r.unplaced).toHaveLength(0);
    expect(r.boards.reduce((s, b) => s + b.placements.length, 0)).toBe(60);
    for (const b of r.boards) expect(verifyLayout(b, settings, pieceMap(pieces))).toEqual([]);
  });

  it("detects overlaps, kerf violations and forbidden rotation", () => {
    const pieces = [piece("a", 100, 100, false), piece("b", 100, 100, false)];
    const bad = {
      index: 0,
      sheetLength: 1000,
      sheetWidth: 500,
      placements: [
        { pieceId: "a", label: "a", x: 0, y: 0, sizeX: 100, sizeY: 100, rotated: false },
        { pieceId: "b", label: "b", x: 102, y: 0, sizeX: 100, sizeY: 100, rotated: true },
      ],
      freeRects: [],
      boardAreaM2: 0.5,
      usedAreaM2: 0.02,
      wasteAreaM2: 0.48,
      utilizationPct: 4,
    };
    const problems = verifyLayout(bad, { kerfMm: 4, trimMm: 0 }, pieceMap(pieces));
    expect(problems.some((p) => p.includes("closer than the kerf"))).toBe(true);
    expect(problems.some((p) => p.includes("rotated against"))).toBe(true);
  });

  it("is deterministic regardless of input order", () => {
    const pieces = Array.from({ length: 20 }, (_, i) => piece(`p${i}`, 300 + i * 17, 200 + ((i * 31) % 300)));
    const a = optimizeCutting(pieces, { length: 2800, width: 2070 }, { kerfMm: 4, trimMm: 10 });
    const b = optimizeCutting([...pieces].reverse(), { length: 2800, width: 2070 }, { kerfMm: 4, trimMm: 10 });
    expect(b).toEqual(a);
  });
});

// ---------------------------------------------------------------------------- edge banding

describe("edge banding", () => {
  const part = (id: string): ManufacturingPart => ({
    id,
    instanceId: "c1",
    instanceName: "C1",
    source: "cabinet",
    type: "shelf",
    name: "Shelf",
    materialSlot: "shelf",
    materialId: "body-18",
    length: 600,
    width: 300,
    cutLength: 598,
    cutWidth: 299,
    thickness: 18,
    grain: "length",
    edges: [
      { edge: "L1", position: "front", materialId: "abs-1", thicknessMm: 1, lengthMm: 600 },
      { edge: "W1", position: "right", materialId: "abs-1", thicknessMm: 1, lengthMm: 300 },
    ],
    notes: [],
  });

  it("sums banded edges with quantities, allowance and waste", () => {
    const [g] = calculateEdgeBanding([part("a"), part("b")], CATALOG, 20);
    expect(g).toMatchObject({ edgeCount: 4, netLengthM: 1.8, allowanceM: 0.08, totalLengthM: 1.88, wastePct: 5, requiredWithWasteM: 1.974 });
  });

  it("ignores edges that are not banded", () => {
    expect(calculateEdgeBanding([{ ...part("a"), edges: [] }], CATALOG, 20)).toEqual([]);
  });

  it("matches the banded edges the cabinet engine generated", () => {
    const res = generateCabinet(cabinet("base_double_door", "c1"));
    if (!res.ok) throw new Error("fixture invalid");
    const expected = res.cabinet.parts
      .filter((p) => p.kind === "panel")
      .flatMap((p) => p.edges.filter((e) => e.band).map((e) => (e.edge.startsWith("L") ? p.length : p.width)))
      .reduce((s, l) => s + l, 0);
    const { parts } = collectParts([{ instanceId: "c1", name: "C1", config: cabinet("base_double_door", "c1"), engineVersion: 1 }], []);
    const total = calculateEdgeBanding(parts, CATALOG, 0).reduce((s, g) => s + g.netLengthM, 0);
    expect(total).toBeCloseTo(expected / 1000, 3);
  });
});

// ---------------------------------------------------------------------------- hardware

describe("hardware rules", () => {
  it("hinges follow the configured height table", () => {
    const rules = DEFAULT_MANUFACTURING_SETTINGS.hardware.hinges;
    expect(hingesFor(900, rules)?.count).toBe(2);
    expect(hingesFor(901, rules)?.count).toBe(3);
    expect(hingesFor(2001, rules)?.count).toBe(5);
    expect(hingesFor(1200, [{ maxDoorHeight: 900, count: 2 }])).toBeNull();
  });

  it("counts hinges, handles and legs from the generated cabinet", () => {
    const r = generateManufacturing(input([cabinet("base_double_door", "c1", { base: { type: "legs", height: 150 } })]));
    const qty = (cat: string) => r.hardware.filter((h) => h.category === cat).reduce((s, h) => s + h.quantity, 0);
    expect(qty("hinge")).toBe(4); // two doors below 900 mm
    expect(qty("handle")).toBe(2);
    expect(qty("legs")).toBe(4);
    expect(qty("runner")).toBe(0);
  });

  it("counts runner pairs per drawer, lift sets per flap and pull-out sets", () => {
    const r = generateManufacturing(input([cabinet("base_drawer", "d1"), cabinet("wall_lift_up", "w1"), cabinet("base_pullout", "x1")]));
    const line = (cat: string) => r.hardware.filter((h) => h.category === cat).reduce((s, h) => s + h.quantity, 0);
    expect(line("runner")).toBe(3 + 1);
    expect(line("lift")).toBe(1);
    expect(line("pullout")).toBe(1);
    expect(r.hardware.find((h) => h.category === "runner")?.unit).toBe("pair");
  });

  it("reports missing hardware and missing rules instead of inventing them", () => {
    const c = cabinet("base_double_door", "c1");
    const r = generateManufacturing(input([{ ...c, hardware: { ...c.hardware, hinge: null } }]));
    expect(r.issues.find((i) => i.code === "hardware_missing")?.message).toMatch(/4 × hinges/);
    expect(r.issues.some((i) => i.code === "shelf_support_rule_missing")).toBe(true);
    expect(r.issues.some((i) => i.code === "fixings_rule_missing" && i.severity === "info")).toBe(true);
    expect(r.status).toBe("blocked");
  });

  it("counts shelf supports only when a rule is configured", () => {
    const settings: ManufacturingSettings = { ...DEFAULT_MANUFACTURING_SETTINGS, hardware: { ...DEFAULT_MANUFACTURING_SETTINGS.hardware, shelfSupports: { hardwareId: "pin-5", perShelf: 4 } } };
    const r = generateManufacturing(input([cabinet("wall_double_door", "w1")], { settings }));
    const shelves = r.parts.filter((p) => p.type === "shelf").length;
    expect(r.hardware.find((h) => h.category === "shelf_support")?.quantity).toBe(shelves * 4);
    expect(r.issues.some((i) => i.code === "hardware_unknown" && i.materialId === "pin-5")).toBe(true);
  });
});

// ---------------------------------------------------------------------------- validation

describe("manufacturing validation", () => {
  it("blocks when materials are missing, unknown or preview-only", () => {
    const c = createDefaultConfig("base_single_door", "c1");
    const preview: ManufacturingMaterial = { ...board("preview:white", 18), source: "preview", thicknessMm: null, sheet: null };
    const r = generateManufacturing(
      // Fronts have no workshop default, so an empty front is still "missing"; the back would use the workshop board.
      input([{ ...c, materials: { ...c.materials, body: "preview:white", back: "nope" } }], { catalog: { ...CATALOG, materials: [...CATALOG.materials, preview] } }),
    );
    const codes = new Set(r.issues.map((i) => i.code));
    expect(codes.has("material_missing")).toBe(true);
    expect(codes.has("material_unknown")).toBe(true);
    expect(codes.has("material_preview_only")).toBe(true);
    expect(codes.has("banding_material_missing")).toBe(true);
    expect(r.status).toBe("blocked");
    expect(r.cuttingPlans).toHaveLength(0);
  });

  it("detects thickness mismatches (e.g. 16 mm drawer boxes falling back to an 18 mm body board)", () => {
    const c = cabinet("base_drawer", "d1");
    const r = generateManufacturing(input([{ ...c, materials: { ...c.materials, drawerBox: null } }]));
    expect(r.issues.some((i) => i.code === "thickness_mismatch" && i.message.includes("16 mm"))).toBe(true);
  });

  it("reports parts that only fit against the grain and parts larger than the sheet", () => {
    const small = { ...CATALOG, materials: CATALOG.materials.map((m) => (m.id === "front-oak-18" ? { ...m, sheet: { length: 600, width: 1000 } } : m)) };
    const r = generateManufacturing(input([cabinet("tall_pantry", "t1")], { catalog: small }));
    expect(r.issues.some((i) => i.code === "grain_prevents_fit" || i.code === "part_exceeds_sheet")).toBe(true);
    expect(r.issues.some((i) => i.code === "part_unplaced")).toBe(true);
  });

  it("reports invalid cabinets instead of omitting them", () => {
    const c = cabinet("base_double_door", "c1", { width: 5 });
    const r = generateManufacturing(input([c]));
    expect(r.issues.some((i) => i.code === "cabinet_invalid" && i.instanceId === "c1")).toBe(true);
    expect(r.status).toBe("blocked");
  });

  it("rejects invalid saw settings", () => {
    const settings = { ...DEFAULT_MANUFACTURING_SETTINGS, cutting: { kerfMm: -1, trimMm: 10 } };
    const r = generateManufacturing(input([cabinet("base_double_door", "c1")], { settings }));
    expect(r.issues.some((i) => i.code === "kerf_invalid")).toBe(true);
    expect(r.cuttingPlans).toHaveLength(0);
  });

  it("is never production-ready while warnings or errors exist", () => {
    const r = generateManufacturing(input([cabinet("base_double_door", "c1")]));
    expect(r.status).not.toBe("ready");
    const rules: ManufacturingSettings = {
      ...DEFAULT_MANUFACTURING_SETTINGS,
      hardware: { ...DEFAULT_MANUFACTURING_SETTINGS.hardware, shelfSupports: { hardwareId: "hinge-110", perShelf: 4 }, perCabinet: [{ hardwareId: "leg-100", quantity: 1 }] },
    };
    const ok = generateManufacturing(input([cabinet("base_double_door", "c1")], { settings: rules }));
    expect(ok.summary.errors).toBe(0);
    expect(ok.status).toBe(ok.summary.warnings ? "review" : "ready");
  });
});

// ---------------------------------------------------------------------------- BOM, cutting list, integration

describe("BOM and cutting list", () => {
  const configs = [cabinet("base_double_door", "c1"), cabinet("base_drawer", "c2"), cabinet("wall_double_door", "c3"), cabinet("tall_pantry", "c4")];
  const countertop = { id: "ct1", name: "Worktop 1", lengthMm: 1400, depthMm: 560, thicknessMm: 38, overhang: { front: 20, back: 0, left: 0, right: 20 }, materialId: "worktop-38" };
  const result = generateManufacturing(input(configs, { countertops: [countertop] }));

  it("takes part sizes from the cabinet engine unchanged", () => {
    const res = generateCabinet(configs[0]);
    if (!res.ok) throw new Error("fixture invalid");
    for (const p of res.cabinet.parts.filter((x) => x.kind === "panel")) {
      const m = result.parts.find((x) => x.id === `c1:${p.key}`)!;
      expect([m.cutLength, m.cutWidth, m.thickness, m.length, m.width]).toEqual([p.cutLength, p.cutWidth, p.thickness, p.length, p.width]);
    }
  });

  it("groups identical parts per instance and keeps every part id", () => {
    const ids = result.cuttingList.flatMap((r) => r.partIds);
    expect(ids.sort()).toEqual(result.parts.map((p) => p.id).sort());
    expect(result.cuttingList.reduce((s, r) => s + r.quantity, 0)).toBe(result.parts.length);
    const sides = result.cuttingList.find((r) => r.instanceId === "c1" && r.partType === "side_left");
    expect(sides?.quantity).toBe(1);
  });

  it("aggregates boards by material and thickness with net area and waste", () => {
    const boards = result.bom.filter((b) => b.kind === "board");
    const keys = boards.map((b) => `${b.itemId}|${b.thicknessMm}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const b of boards) {
      const net = result.parts.filter((p) => p.materialId === b.itemId && p.thickness === b.thicknessMm).reduce((s, p) => s + p.cutLength * p.cutWidth, 0) / 1e6;
      expect(b.netAreaM2).toBeCloseTo(net, 3);
      expect(b.requiredWithWaste).toBeCloseTo(net * 1.1, 2);
      expect(b.unit).toBe("sheet");
      expect(b.sources.reduce((s, x) => s + x.quantity, 0)).toBe(result.parts.filter((p) => p.materialId === b.itemId && p.thickness === b.thicknessMm).length);
    }
  });

  it("countertops are cut from worktop stock with their overhangs", () => {
    const top = result.parts.find((p) => p.id === "ct1:countertop")!;
    expect([top.cutLength, top.cutWidth, top.thickness]).toEqual([1420, 580, 38]);
    expect(result.cuttingPlans.find((p) => p.materialId === "worktop-38")?.boards).toHaveLength(1);
  });

  it("places every part on valid layouts", () => {
    expect(result.issues.filter((i) => i.code === "part_unplaced")).toEqual([]);
    const placed = result.cuttingPlans.reduce((s, p) => s + p.boards.reduce((n, b) => n + b.placements.length, 0), 0);
    expect(placed).toBe(result.parts.length);
    for (const plan of result.cuttingPlans) {
      const pieces = new Map(
        result.parts.map((p) => [p.id, { id: p.id, label: p.id, length: p.cutLength, width: p.cutWidth, canRotate: !(p.grain === "length" && plan.materialId === "front-oak-18") && !(p.grain === "length" && plan.materialId === "worktop-38") }]),
      );
      for (const b of plan.boards) expect(verifyLayout(b, plan.settings, pieces)).toEqual([]);
      expect(plan.wasteAreaM2).toBeCloseTo(plan.boardAreaM2 - plan.usedAreaM2, 3);
    }
  });

  it("keeps grain-constrained fronts unrotated on a directional decor", () => {
    const fronts = result.cuttingPlans.find((p) => p.materialId === "front-oak-18")!;
    expect(fronts.boards.flatMap((b) => b.placements).every((p) => !p.rotated)).toBe(true);
  });

  it("buildBom and buildCuttingList are pure re-usable steps", () => {
    const { parts } = collectParts(input(configs).cabinets, []);
    expect(buildCuttingList(parts, CATALOG, "p-1")).toEqual(buildCuttingList([...parts].reverse(), CATALOG, "p-1"));
    expect(buildBom(parts, [], [], [], CATALOG).every((b) => b.unit === "m2")).toBe(true);
  });

  it("exports CSV with project metadata and escaped values", () => {
    const csv = toCsv("cutting-list", result, "2026-12-16T10:00:00Z");
    expect(csv.split("\r\n")[0]).toBe("Projekti,Kitchen");
    expect(csv).toContain("ID e projektit,p-1");
    expect(csv).toContain("ID e pjesës,ID e projektit,ID e kutisë");
    const quoted = toCsv("summary", { ...result, project: { ...result.project, name: 'Ann "A", kitchen' } }, "x");
    expect(quoted.split("\r\n")[0]).toBe('Projekti,"Ann ""A"", kitchen"');
  });
});

describe("consistency and regeneration", () => {
  const base = input([cabinet("base_double_door", "c1"), cabinet("wall_double_door", "c2")]);

  it("same input → same result and hash, independent of row order", () => {
    const a = generateManufacturing(base);
    const b = generateManufacturing({ ...base, cabinets: [...base.cabinets].reverse() });
    expect(b).toEqual(a);
  });

  it("hash ignores JSON key order", () => {
    const c = base.cabinets[0];
    const reordered = { ...c, config: Object.fromEntries(Object.entries(c.config as Record<string, unknown>).reverse()) };
    expect(manufacturingInputHash({ ...base, cabinets: [reordered, base.cabinets[1]] })).toBe(manufacturingInputHash(base));
  });

  it("changing a cabinet dimension, material or setting invalidates the stored result", () => {
    const stored = generateManufacturing(base);
    const wider = { ...base, cabinets: [{ ...base.cabinets[0], config: cabinet("base_double_door", "c1", { width: 900 }) }, base.cabinets[1]] };
    expect(manufacturingInputHash(wider)).not.toBe(stored.inputHash);
    const regenerated = generateManufacturing(wider);
    const side = (r: typeof stored) => r.parts.find((p) => p.id === "c1:bottom")!.cutLength;
    expect(side(regenerated)).toBeGreaterThan(side(stored));

    const otherFront = { ...base, cabinets: [{ ...base.cabinets[0], config: cabinet("base_double_door", "c1", { materials: { ...cabinet("base_double_door", "c1").materials, front: "body-18" } }) }, base.cabinets[1]] };
    expect(manufacturingInputHash(otherFront)).not.toBe(stored.inputHash);
    expect(manufacturingInputHash({ ...base, settings: { ...base.settings, cutting: { kerfMm: 3, trimMm: 10 } } })).not.toBe(stored.inputHash);
  });
});
