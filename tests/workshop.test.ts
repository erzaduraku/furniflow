import { describe, expect, it } from "vitest";

import { createPresetConfig, generateCabinet, WORKSHOP_PRESETS, type CabinetConfig } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, verifyLayout, type ManufacturingInput } from "@/engines/manufacturing";
import { assemblyMinutes, assemblySteps, stepNeeds } from "@/features/workshop/logic/assembly";
import { cutSequence } from "@/features/workshop/logic/cut-sequence";
import { nestSheets, type NestPiece } from "@/features/workshop/logic/nest";
import { buildComponents, componentBanding, componentHardware, designCategories, labelIndex } from "@/features/workshop/logic/parts";
import { cabinetName, edgeText, hardwareName, materialText } from "@/features/workshop/labels";
import { sheetStrips, stripText } from "@/features/workshop/components/strip-text";
import { buildSheetGroups, nestGroups, numberSheets, sheetTotals } from "@/features/workshop/logic/sheets";
import { qrMatrix } from "@/lib/qr/qr";

const input = (configs: CabinetConfig[]): ManufacturingInput => ({
  project: { id: "p", name: "Kuzhina", code: null, version: 1 },
  cabinets: configs.map((config, i) => ({ instanceId: `c${i}`, name: `Kutia ${i + 1}`, config, engineVersion: 1 })),
  countertops: [{ id: "top", name: "Banaku", lengthMm: 1200, depthMm: 560, thicknessMm: 38, overhang: { front: 20, back: 0, left: 0, right: 0 }, materialId: null }],
  catalog: { materials: [], hardware: [] },
  settings: DEFAULT_MANUFACTURING_SETTINGS,
});

const configs = WORKSHOP_PRESETS.map((p, i) => createPresetConfig(p.id, `c${i}`)).filter((c): c is CabinetConfig => !!c);
const result = generateManufacturing(input(configs));
const components = buildComponents(result, new Map(configs.map((c, i) => [`c${i}`, c.type.startsWith("wall") ? "wall" : c.type.startsWith("tall") ? "tall" : "base"] as const)));

const pieces = (list: [number, number, number, boolean?][]): NestPiece[] =>
  list.flatMap(([length, width, n, locked], i) => Array.from({ length: n }, (_, k) => ({ id: `p${i}-${k}`, label: `p${i}-${k}`, length, width, canRotate: !locked })));
const check = (list: NestPiece[], boards: ReturnType<typeof nestSheets>["boards"]) => {
  const map = new Map(list.map((p) => [p.id, p]));
  for (const b of boards) expect(verifyLayout(b, { kerfMm: 4, trimMm: 10 }, map)).toEqual([]);
};

describe("buildParts", () => {
  it("keeps every number of the cutting list", () => {
    expect(components.flatMap((c) => c.parts.flatMap((p) => p.partIds)).sort()).toEqual(result.parts.map((p) => p.id).sort());
    for (const { part } of labelIndex(components).values()) {
      const source = result.parts.find((p) => p.id === part.partIds[0])!;
      expect([part.length, part.width, part.thickness, part.edges.length]).toEqual([source.cutLength, source.cutWidth, source.thickness, source.edges.length]);
    }
  });

  it("gives stable codes and numbers in assembly order", () => {
    expect(components.map((c) => c.code)).toEqual([...new Set(components.map((c) => c.code))]);
    expect(components[0].code).toBe("K1");
    expect(components.at(-1)?.code).toBe("B1");
    const shuffled = { cuttingList: [...result.cuttingList].reverse() };
    const again = buildComponents(shuffled, new Map(configs.map((c, i) => [`c${i}`, c.type.startsWith("wall") ? "wall" : c.type.startsWith("tall") ? "tall" : "base"] as const)));
    expect(again).toEqual(components);
    expect(components[0].parts.slice(0, 3).map((p) => p.type)).toEqual(["side_left", "side_right", "bottom"]);
  });

  it("finds the category of a deleted cabinet in the approved designs, newest first", () => {
    const design = (category: string) => ({ rooms: [{ furniture: [{ id: "c1", category }] }, {}] });
    expect(designCategories([null, {}, design("wall"), design("base")])).toEqual(new Map([["c1", "wall"]]));
  });

  it("splits banding and hardware per cabinet without losing any", () => {
    const meters = components.flatMap((c) => componentBanding(result.edgeBanding, c.id)).reduce((s, g) => s + g.meters, 0);
    expect(meters).toBeCloseTo(result.edgeBanding.reduce((s, g) => s + g.netLengthM, 0), 2);
    const count = components.flatMap((c) => componentHardware(result.hardware, c.id)).reduce((s, h) => s + h.quantity, 0);
    expect(count).toBe(result.hardware.reduce((s, h) => s + h.quantity, 0));
  });

  it("names hardware without a product in Albanian", () => {
    expect(hardwareName({ category: "hinge", hardwareId: null, name: "Hinges (not selected)" })).toBe("Mentesha");
    expect(hardwareName({ category: "screw", hardwareId: "x-1", name: "x-1" })).toBe("Vida");
    expect(hardwareName({ category: "hinge", hardwareId: "x-2", name: "Blum 110°" })).toBe("Blum 110°");
  });

  it("writes the real thickness once", () => {
    expect(materialText("Iverica e bardhë 18 mm", 16)).toBe("Iverica e bardhë 16 mm");
    expect(materialText("Mediapan", 18)).toBe("Mediapan 18 mm");
    expect(materialText(null, 18)).toBe("Pa material");
  });

  it("writes generated cabinet names in full and keeps typed ones", () => {
    expect(cabinetName("Dyer 40", "base")).toBe("Kutia poshtë me derë 40");
    expect(cabinetName("Lart 60", "wall")).toBe("Kutia lart 60");
    expect(cabinetName("Kutia e gjyshes 40", "base")).toBe("Kutia e gjyshes 40");
  });

  it("describes banded edges", () => {
    expect(edgeText([])).toBe("—");
    expect(edgeText([{ position: "front", thicknessMm: 1 }])).toBe("1 anë (para) · 1 mm");
    expect(edgeText((["left", "right", "top", "bottom"] as const).map((position) => ({ position, thicknessMm: 2 })))).toBe("4 anë · 2 mm");
  });
});

/** The seven cabinets of the design's sample order: boards of the 18 mm chipboard. */
const SAMPLE = pieces([
  [780, 560, 10], [564, 544, 4], [264, 544, 1], [564, 100, 8], [264, 100, 2], [562, 500, 1], [262, 500, 1],
  [720, 304, 4], [764, 304, 2], [564, 304, 2], [762, 290, 2], [562, 290, 2],
]);

describe("nestSheets", () => {
  it("nests the sample order on two sheets, inside the trim and one kerf apart", () => {
    const { boards, unplaced } = nestSheets(SAMPLE);
    expect(unplaced).toEqual([]);
    expect(boards.length).toBe(2);
    expect(boards[0].utilizationPct).toBeGreaterThan(80);
    expect(boards.flatMap((b) => b.placements).length).toBe(SAMPLE.length);
    check(SAMPLE, boards);
  });

  it("is deterministic and independent of the input order", () => {
    expect(nestSheets([...SAMPLE].reverse())).toEqual(nestSheets(SAMPLE));
  });

  it("turns parts only when the grain is not locked", () => {
    const tall = pieces([[2000, 600, 2, true]]);
    expect(nestSheets(tall).boards.flatMap((b) => b.placements).every((p) => !p.rotated && p.sizeX === 2000)).toBe(true);
    const long = pieces([[600, 2400, 1, true]]);
    expect(nestSheets(long).unplaced.length).toBe(1);
    expect(nestSheets(long, { grainLocked: false }).boards[0].placements[0].rotated).toBe(true);
  });

  it("reports parts larger than the sheet", () => {
    const { boards, unplaced } = nestSheets(pieces([[3000, 500, 1]]));
    expect(boards).toEqual([]);
    expect(unplaced.length).toBe(1);
  });
});

describe("cutSequence", () => {
  const settings = { kerf: 4, trim: 10 };
  it("rips first, then cuts the strips, and reaches every part", () => {
    for (const board of nestSheets(SAMPLE).boards) {
      const { strips, cuts } = cutSequence(board, settings);
      expect(strips.flatMap((s) => s.parts.map((p) => p.pieceId)).sort()).toEqual(board.placements.map((p) => p.pieceId).sort());
      const firstStripCut = cuts.findIndex((c) => c.strip !== null);
      expect(cuts.slice(0, firstStripCut).every((c) => c.axis === "rip" && c.strip === null)).toBe(true);
      expect(cuts.slice(firstStripCut).every((c) => c.strip !== null)).toBe(true);
      for (const s of strips) expect(Math.max(...s.parts.map((p) => p.sizeY))).toBeLessThanOrEqual(s.size);
    }
  });

  it("gives the fence settings of a simple sheet", () => {
    const { strips, cuts } = cutSequence(nestSheets(pieces([[800, 500, 2, true], [800, 300, 1, true]])).boards[0], settings);
    expect(strips.map((s) => [s.axis, s.size, s.parts.length])).toEqual([["rip", 500, 3]]);
    expect(cuts.map((c) => [c.axis, c.size])).toEqual([["rip", 500], ["cross", 800], ["cross", 800], ["cross", 800], ["rip", 300]]);
  });

  it("keeps stacked parts one panel until their own cut", () => {
    const board = nestSheets(pieces([[800, 600, 1, true], [500, 298, 2, true]])).boards[0];
    const [strip] = cutSequence(board, settings).strips;
    expect(strip.steps.map((s) => s.pieces.map((p) => [p.ids.length, p.size]))).toEqual([[[1, 800], [2, 500]], [[1, 298], [1, 298]]]);
    expect(stripText(strip, (id) => id)).toBe("Prit: p0-0 800 mm, p1-0 + p1-1 500 mm. Pastaj ndaj p1-0 + p1-1: p1-0 298 mm, p1-1 298 mm.");
  });

  it("copes with a decimal kerf and trim", () => {
    const list = pieces([[800, 600, 1, true], [500, 298, 2, true], [701.3, 299.7, 7, true], [333.3, 100.1, 9, true]]);
    for (const [kerf, trim] of [[3.2, 10.1], [4.4, 7.7], [0, 0]]) {
      const boards = nestSheets(list, { kerf, trim }).boards;
      for (const s of boards.flatMap((b) => cutSequence(b, { kerf, trim }).strips)) {
        const sizes = s.steps.flatMap((x) => x.pieces.map((p) => p.size));
        expect(sizes.every((v) => v === Math.round(v * 10) / 10)).toBe(true);
        for (const p of s.parts) if (s.parts.length > 1) expect(s.steps.some((x) => x.pieces.some((q) => q.ids.length === 1 && q.ids[0] === p.pieceId))).toBe(true);
      }
    }
  });

  it("handles the layouts stored in the BOM", () => {
    const catalog = { hardware: [], materials: [...new Map(result.parts.filter((p) => p.materialId).map((p) => [`${p.materialId}|${p.thickness}`, p])).values()].map((p) => ({ id: p.materialId!, name: p.materialId!, productCode: null, category: "melamine" as const, thicknessMm: p.thickness, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: null, source: "database" as const })) };
    const plans = generateManufacturing({ ...input(configs), catalog }).cuttingPlans;
    expect(plans.length).toBeGreaterThan(0);
    for (const board of plans.flatMap((p) => p.boards)) {
      const { strips } = cutSequence(board, settings);
      expect(strips.flatMap((s) => s.parts).length).toBe(board.placements.length);
      // Every panel named in a step comes from an earlier piece of the same strip, and each part ends up alone.
      for (const s of strips)
        for (const step of s.steps.slice(1)) expect(s.steps.some((e) => e !== step && e.pieces.some((p) => p.ids.join() === step.ids.join()))).toBe(true);
    }
  });
});

describe("assemblySteps", () => {
  it("covers every part of every workshop cabinet exactly once in six steps", () => {
    configs.forEach((config, i) => {
      const generated = generateCabinet(config);
      if (!generated.ok) throw new Error(`preset ${i}`);
      const { cabinet } = generated;
      const steps = assemblySteps({ category: cabinet.category, types: new Set(cabinet.parts.map((p) => p.type)), groovedBack: true });
      expect(steps.length).toBe(6);
      expect(assemblyMinutes(steps)).toBeGreaterThanOrEqual(20);
      for (const p of cabinet.parts) expect(steps.filter((s) => s.types.includes(p.type)).length).toBe(1);
      const component = components.find((c) => c.id === `c${i}`)!;
      expect(steps.flatMap((s) => stepNeeds(s, component.parts, []).parts).length).toBe(component.parts.length);
    });
  });
});

describe("assembly texts", () => {
  it("speaks of grooves only when the back sits in grooves", () => {
    const texts = (groovedBack: boolean) => assemblySteps({ category: "base", types: new Set(["side_left", "side_right", "bottom", "back", "top"]), groovedBack }).map((s) => `${s.title} ${s.text} ${s.tip}`).join(" ");
    expect(texts(true)).toMatch(/kanal/);
    expect(texts(false)).not.toMatch(/kanal/);
    const order = (groovedBack: boolean) => assemblySteps({ category: "base", types: new Set(["back", "top"]), groovedBack }).flatMap((s) => s.types);
    expect(order(true)).toEqual(["back", "top"]);
    expect(order(false)).toEqual(["top", "back"]);
  });
});

describe("qrMatrix", () => {
  it("fits a part id and refuses longer text", () => {
    expect(qrMatrix("6f1c2f8e-5f1b-4f0e-9f53-2d4c0c1b8a77:drawer-box-front-0-0-1")?.length).toBe(33);
    expect(qrMatrix("x".repeat(107))).toBeNull();
  });
});

describe("order sheets", () => {
  it("puts every board part of the order on exactly one numbered sheet", () => {
    const { groups, hasWorktops } = buildSheetGroups(result);
    expect(hasWorktops).toBe(true);
    const sheets = numberSheets(nestGroups(groups));
    expect(sheets.map((s) => s.nr)).toEqual(sheets.map((_, i) => i + 1));
    const placed = [...sheets.flatMap((s) => s.board.placements.map((p) => p.pieceId)), ...nestGroups(groups).flatMap((g) => g.unplaced)];
    expect(placed.sort()).toEqual(result.parts.filter((p) => p.type !== "countertop").map((p) => p.id).sort());
    for (const s of sheets) expect(stripText(sheetStrips(s)[0], (id) => id)).toMatch(/^Prit: /);
  });

  it("keeps the sheets the BOM counted when the catalog knows the sheet size", () => {
    const material = result.parts.find((p) => p.type === "side_left")!;
    const catalog = { hardware: [], materials: [{ id: material.materialId!, name: "Iverica", productCode: null, category: "melamine" as const, thicknessMm: material.thickness, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: null, source: "database" as const }] };
    const stored = generateManufacturing({ ...input(configs), catalog });
    const group = nestGroups(buildSheetGroups(stored).groups).find((g) => !g.standard)!;
    expect(sheetTotals(group).sheets).toBe(stored.bom.find((b) => b.kind === "board" && b.itemId === material.materialId && b.thicknessMm === material.thickness)?.quantity);
  });
});
