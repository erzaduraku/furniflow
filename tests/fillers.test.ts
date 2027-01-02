import { beforeEach, describe, expect, it } from "vitest";

import { cabinetConfigSchema, createDefaultConfig, generateCabinet, isPanel, type CabinetConfig } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, FILLER_SCREWS_ID, generateManufacturing, manufacturingInputHash, type ManufacturingInput, type ManufacturingMaterial } from "@/engines/manufacturing";
import { diffDesignVersions, type DesignSnapshot } from "@/features/changes/diff";
import { buildSavePayload, useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { includedLines } from "@/features/quotations/manual";
import { generateQuotationLines, type PricingConfig } from "@/features/quotations/pricing/engine";
import { buildComponents, componentHardware } from "@/features/workshop/logic/parts";
import { woodScrew } from "@/lib/hardware/choose";
import type { PriceItem } from "@/lib/hardware/price-item";
import { unitOf } from "@/lib/hardware/price-list";
import { readHardwareRules } from "@/lib/hardware/rules";
import { gapFindings } from "@/lib/kitchen/advice-rules";
import { adviseKitchen } from "@/lib/kitchen/advise";
import { kitchenConfig, placedCabinet, upperConfig, type CabinetKind } from "@/lib/kitchen/cabinets";
import { editKitchen } from "@/lib/kitchen/edit";
import { classifyGap, DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { fillGaps, isCorner, kitchenGaps, needsFillerUpgrade, upgradeFillers, withoutFillers } from "@/lib/kitchen/fillers";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { placementAt, wallRunFrame } from "@/lib/kitchen/run-frame";
import { gapWidth, isFillerItem, kitchenRuns } from "@/lib/kitchen/units";
import { KITCHEN_TEMPLATES, templateById } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const LENGTH = 3000;
const room = kitchenRoom(LENGTH, 2600, { openings: [], water: false });
const ctx = roomContext(room);
const frame = wallRunFrame(ctx.frames[0]);
const makeId = idFactory();

type Item = { kind: CabinetKind | "upper"; s: number; width: number; patch?: Partial<CabinetConfig> };

/** Cabinets on wall A at the given places, as they were stored before fillers were parts when `old`. */
function kitchen(items: Item[], extra: Partial<LayoutDocument> = {}, old = false): LayoutDocument {
  const cabinets = items.map(({ kind, s, width, patch }) => {
    const id = makeId();
    const made = kind === "upper" ? upperConfig(id, width, 720, null) : kitchenConfig(kind, id, width, { baseHeightMm: 880, ceilingMm: room.ceilingHeightMm });
    const config = { ...made, ...patch };
    if (old) delete config.fillersVersion;
    return placedCabinet(config, `Kutia ${id.slice(-3)}`, placementAt(frame, s, kind === "upper" ? 1400 : 0));
  });
  return { projectId: room.projectId, roomId: room.id, cabinets, countertops: [], objects: [], ...extra };
}

/** Base cabinets from the left wall up to a gap of this width at the right wall. */
const withGap = (gapMm: number, extra: Partial<LayoutDocument> = {}, old = false) =>
  kitchen([{ kind: "door", s: 0, width: 900 }, { kind: "drawer", s: 900, width: 900 }, { kind: "door", s: 1800, width: 600 }, { kind: "door", s: 2400, width: LENGTH - 2400 - gapMm }], extra, old);

const fillersOf = (layout: LayoutDocument) => layout.cabinets.filter(isFillerItem);
const fill = (layout: LayoutDocument) => fillGaps(ctx, layout, { makeId });
const partsOf = (cabinet: PlacedCabinet, layout: LayoutDocument) => {
  const made = generateCabinet(cabinet.config, { room: layout.materialDefaults });
  if (!made.ok) throw new Error(made.errors[0].message);
  return made.cabinet.parts;
};
const only = <T>(list: readonly T[]): T => {
  expect(list).toHaveLength(1);
  return list[0];
};

const board = (id: string, thicknessMm: number, extra: Partial<ManufacturingMaterial> = {}): ManufacturingMaterial => ({
  id, name: id, productCode: id, category: "melamine", thicknessMm, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: 10, source: "database", ...extra,
});
const manufacturing = (layout: LayoutDocument, settings = DEFAULT_MANUFACTURING_SETTINGS): ManufacturingInput => ({
  project: { id: "p", name: "Kuzhina", code: null, version: 1 },
  cabinets: layout.cabinets.map((c) => ({ instanceId: c.id, name: c.name, config: c.config, engineVersion: 1, roomMaterials: layout.materialDefaults ?? {} })),
  countertops: [],
  catalog: { materials: [board("lis", 18, { hasGrain: true }), board("trup", 18)], hardware: [] },
  settings,
});

describe("filler rules", () => {
  it("sorts gaps by the workshop limits", () => {
    expect([0, 2, 3, 19, 20, 150, 151, 300].map((mm) => classifyGap(mm))).toEqual(["none", "none", "small", "small", "filler", "filler", "wide", "wide"]);
  });

  it("reads stored limits over the defaults and ignores broken ones", () => {
    expect(readHardwareRules(null).fillers).toBeUndefined();
    expect(readHardwareRules({ fillers: { scribeMm: 15, screws: 6 } }).fillers).toEqual({ ...DEFAULT_FILLER_RULES, scribeMm: 15, screws: 6 });
    expect(readHardwareRules({ fillers: { scribeMm: "a lot" } }).fillers).toBeUndefined();
    expect(classifyGap(180, { ...DEFAULT_FILLER_RULES, maxMm: 200 })).toBe("filler");
  });
});

describe("a filler at the wall", () => {
  it("closes only gaps between 20 and 150 mm", () => {
    for (const mm of [2, 10, 19, 151, 280]) expect(fillersOf(fill(withGap(mm)))).toEqual([]);
    for (const mm of [20, 45, 150]) {
      const layout = fill(withGap(mm));
      const filler = only(fillersOf(layout));
      expect(filler.config).toMatchObject({ type: "base_filler", width: mm, filler: { kind: "wall", side: "right" } });
      expect(filler.name).toBe(`Mbushës te muri A · ${mm + 10} mm`);
      expect(validateLayout(ctx, layout)).toEqual([]);
    }
  });

  it("is cut wider at the wall, with a raw wall edge, a note and a batten", () => {
    const layout = fill(withGap(45));
    const [strip, batten] = partsOf(only(fillersOf(layout)), layout);
    expect(strip).toMatchObject({ type: "filler", grain: "length", notes: ["Prite sipas murit"] });
    expect([strip.width, strip.size.x]).toEqual([55, 45]);
    expect(strip.edges.filter((e) => e.band).map((e) => e.position).sort()).toEqual(["bottom", "left", "top"]);
    expect(batten).toMatchObject({ type: "filler_batten", width: 60, length: strip.length });
    expect(batten.edges.filter((e) => e.band)).toEqual([]);
    const made = generateManufacturing(manufacturing(layout)).parts.filter((p) => p.type === "filler" || p.type === "filler_batten");
    expect(made).toHaveLength(2);
    expect(made.find((p) => p.type === "filler")).toMatchObject({ width: 55, cutWidth: 54 });
  });

  it("is as high as the fronts beside it, for base, upper and tall cabinets", () => {
    const at = (kind: Item["kind"]) => fill(kitchen([{ kind, s: 45, width: 600 }]));
    for (const [kind, type] of [["door", "base_filler"], ["upper", "wall_filler"], ["tall", "tall_filler"]] as const) {
      const layout = at(kind);
      const filler = only(fillersOf(layout));
      expect(filler.config.type).toBe(type);
      expect(filler.config.filler?.side).toBe("left");
      const doors = partsOf(layout.cabinets[0], layout).filter((p) => p.type === "door");
      const strip = partsOf(filler, layout).find((p) => p.type === "filler")!;
      expect(strip.length).toBe(Math.max(...doors.map((d) => d.position.y + d.size.y)) - Math.min(...doors.map((d) => d.position.y)));
      expect(filler.placement.elevationMm).toBe(layout.cabinets[0].placement.elevationMm);
    }
  });

  it("takes the front material of the cabinet next to it: part, then cabinet, then room", () => {
    const base = withGap(45, { materialDefaults: { front: "dhoma" } });
    const last = base.cabinets.length - 1;
    const material = (patch: Partial<CabinetConfig>) => {
      const layout = fill({ ...base, cabinets: base.cabinets.map((c, i) => (i === last ? { ...c, config: { ...c.config, ...patch } } : c)) });
      return partsOf(only(fillersOf(layout)), layout).find((p) => p.type === "filler")!.materialId;
    };
    const none = { cabinetMaterial: null, materials: { ...createDefaultConfig("base_single_door", "x").materials } };
    expect(material(none)).toBe("dhoma");
    expect(material({ ...none, cabinetMaterial: "kutia" })).toBe("kutia");
    expect(material({ ...none, cabinetMaterial: "kutia", materials: { ...none.materials, front: "fronti" } })).toBe("fronti");
    expect(material({ ...none, materials: { ...none.materials, front: "fronti", door: "dera" } })).toBe("dera");
  });
});

const medium = () => kitchenRoom(4200, 3600, { sill: 900 });

describe("filling a room", () => {

  it("creates fillers and lists them as changes", () => {
    let seen = 0;
    for (const t of KITCHEN_TEMPLATES) {
      for (const r of [medium(), kitchenRoom(4237, 3613)]) {
        const f = fitTemplateToRoom(t, r, { makeId: idFactory() });
        if (!f.ok) continue;
        expect(validateLayout(roomContext(r), f.layout)).toEqual([]);
        const titles = f.changes.filter((c) => c.id.startsWith("filler:")).map((c) => c.title);
        expect(titles).toHaveLength(fillersOf(f.layout).filter((c) => !isPanel(c.config)).length);
        for (const title of titles) expect(title).toMatch(/^U shtua mbushës \d+ mm (lart )?(në qoshe )?te muri [A-D]$/);
        seen += titles.length;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("puts a 50 mm filler without extra width in the corner of an L", () => {
    const f = fitTemplateToRoom(templateById("l-arra-bardhe")!, medium(), { makeId: idFactory() });
    if (!f.ok) throw new Error(f.reason);
    const corner = only(fillersOf(f.layout).filter((c) => c.config.type === "base_filler" && c.config.filler?.kind === "corner"));
    expect(corner.config.width).toBe(50);
    const strip = partsOf(corner, f.layout).find((p) => p.type === "filler")!;
    expect(strip.notes).toEqual([]);
    expect(strip.edges.filter((e) => e.band)).toHaveLength(4);
    const part = generateManufacturing(manufacturing(f.layout)).parts.find((p) => p.type === "filler" && p.instanceId === corner.id)!;
    expect(part.width).toBe(50);
  });
});

describe("the upper row in a corner", () => {
  const rooms = [medium(), kitchenRoom(5200, 4200), kitchenRoom(4237, 3613), kitchenRoom(4000, 3400, { openings: [] })];

  it("runs up to the corner filler on both walls of an L and a U", () => {
    for (const r of rooms) {
      for (const id of ["l-arra-bardhe", "u-antracit"]) {
        const f = fitTemplateToRoom(templateById(id)!, r, { makeId: idFactory() });
        if (!f.ok) throw new Error(f.reason);
        const inCorner = kitchenGaps(roomContext(r), f.layout).filter((g) => g.run.level === "upper" && isCorner(g));
        expect(inCorner.length).toBeGreaterThan(0);
        for (const g of inCorner) expect([gapWidth(g), g.filler?.config]).toMatchObject([50, { type: "wall_filler", filler: { kind: "corner" } }]);
        // The covered part of the corner cabinet keeps its door clear of the other row.
        const boxes = f.layout.cabinets.filter((c) => c.config.type === "wall_corner");
        expect(boxes).toHaveLength(inCorner.length);
        for (const c of boxes) expect(c.config.blindCorner!.width).toBe(388);
        expect(validateLayout(roomContext(r), f.layout)).toEqual([]);
      }
    }
  });

  it("puts no strip behind the corner cabinet, where nobody sees it", () => {
    const row = kitchen([{ kind: "corner", s: 45, width: 1000 }, { kind: "door", s: 1045, width: 900 }]);
    expect(row.cabinets[0].config.blindCorner?.side).toBe("left");
    expect(fillersOf(fill(row))).toEqual([]);
    expect(gapFindings(ctx, row)).toEqual([]);

    // What is left over on an odd wall goes to the free end.
    const f = fitTemplateToRoom(templateById("l-arra-bardhe")!, kitchenRoom(4237, 3613), { makeId: idFactory() });
    if (!f.ok) throw new Error(f.reason);
    const atWall = fillersOf(f.layout).filter((c) => c.config.filler?.kind === "wall");
    expect(atWall.map((c) => [c.config.type, c.placement.xMm, c.config.width])).toEqual([["base_filler", 0, 37], ["wall_filler", 0, 37]]);
  });

  it("follows the workshop's corner width", () => {
    const f = fitTemplateToRoom(templateById("l-arra-bardhe")!, medium(), { makeId: idFactory(), fillers: { ...DEFAULT_FILLER_RULES, cornerMm: 80 } });
    if (!f.ok) throw new Error(f.reason);
    const corners = fillersOf(f.layout).filter((c) => c.config.filler?.kind === "corner");
    expect(corners.map((c) => [c.config.type, c.config.width]).sort()).toEqual([["base_filler", 80], ["wall_filler", 80]]);
  });

  it("keeps the corner as it was built when an edit hangs the uppers again", () => {
    const again = new Set<string>();
    const hoodInCorner: number[] = [];
    for (const cornerMm of [20, 50, 100, 150]) {
      const r = kitchenRoom(4000, 3400, { openings: [] });
      const at = roomContext(r);
      const newId = idFactory();
      const f = fitTemplateToRoom(templateById("l-arra-bardhe")!, r, { makeId: newId, fillers: { ...DEFAULT_FILLER_RULES, cornerMm } });
      if (!f.ok) throw new Error(f.reason);
      const uppersOf = (l: LayoutDocument) => kitchenRuns(at, l).filter((run) => run.level === "upper");
      for (const unit of kitchenRuns(at, f.layout).filter((run) => run.level === "base").flatMap((run) => run.units)) {
        // The hood of the new hob takes the place of an upper cabinet.
        const next = editKitchen(at, f.layout, { type: "kind", id: unit.id, kind: "hob" }, newId)?.layout;
        if (!next) continue;
        const kept = new Set(f.layout.cabinets.map((c) => c.id));
        for (const run of uppersOf(next)) if (run.units.some((u) => !kept.has(u.id))) again.add(`${cornerMm} ${"AB"[Number(run.frame.wallId !== r.walls[0].id)]}`);
        const corner = kitchenGaps(at, next).filter((g) => g.run.level === "upper" && isCorner(g))[0];
        if (!corner) {
          hoodInCorner.push(cornerMm);
          continue;
        }
        expect([cornerMm, gapWidth(corner)]).toEqual([cornerMm, cornerMm]);
        for (const c of next.cabinets.filter((x) => x.config.type === "wall_corner")) expect(c.config.blindCorner!.width).toBe(338 + cornerMm);
      }
    }
    // Uppers of both walls were hung again, and only a hood right at the corner leaves it open.
    expect([...again].sort()).toEqual(["100 A", "100 B", "150 A", "150 B", "20 A", "20 B", "50 A", "50 B"]);
    expect(hoodInCorner).toEqual([20, 50, 100, 150]);
  });
});

describe("editing", () => {
  it("resizes a filler by moving the cabinet beside it", () => {
    const layout = fill(withGap(45));
    const id = only(fillersOf(layout)).id;
    const next = editKitchen(ctx, layout, { type: "resize", id, widthMm: 95 }, makeId)!;
    expect(only(fillersOf(next.layout)).config.width).toBe(95);
    expect(next.selectId).toBe(id);
    expect(validateLayout(ctx, next.layout)).toEqual([]);
  });

  it("keeps a deleted filler away, and warns with both ways out for a wide gap", () => {
    const layout = fill(withGap(45));
    const bare = editKitchen(ctx, layout, { type: "remove", id: only(fillersOf(layout)).id }, makeId)!.layout;
    expect(fillersOf(bare)).toEqual([]);
    const drawer = kitchenRuns(ctx, bare)[0].units[1];
    expect(fillersOf(editKitchen(ctx, bare, { type: "count", id: drawer.id, count: 4 }, makeId)!.layout)).toEqual([]);

    const labels = (mm: number) => only(gapFindings(ctx, withGap(mm)));
    expect(labels(45).message).toBe("Mbeten 45 mm bosh pranë murit A.");
    expect(labels(45).choices?.map((c) => c.label)).toEqual(["Shto mbushës"]);
    expect(labels(10).message).toContain("Fugë e vogël: zhvendos kutitë ose mbuloje me profil");
    expect(labels(10).choices).toBeUndefined();
    expect(labels(200).message).toContain("Më mirë një kuti 15/20 cm ose raft");
    expect(labels(200).choices?.map((c) => c.label)).toEqual(["Shto mbushës", "Shto kuti"]);
    expect(gapFindings(ctx, layout)).toEqual([]);
  });

  it("offers the same ways out in the advice list, each as a finished kitchen", () => {
    const advice = adviseKitchen(ctx, withGap(200), makeId).find((a) => a.id.startsWith("gap:"))!;
    expect(advice.fix).toBeNull();
    const [strip, box] = advice.options!;
    expect(only(fillersOf(strip.layout)).config.width).toBe(200);
    expect(withoutFillers(box.layout).cabinets).toHaveLength(5);
    for (const o of advice.options!) expect(validateLayout(ctx, o.layout)).toEqual([]);
  });
});

describe("in the furniture editor", () => {
  const editor = () => useLayoutEditor.getState();
  const load = (layout: LayoutDocument, options = {}) =>
    editor().load(room, { cabinets: layout.cabinets.map((cabinet) => ({ cabinet, updatedAt: "2026-12-26T10:00:00Z" })), countertops: [], unplaced: [] }, true, room.projectId, PREVIEW_CATALOG, options);
  const doc = () => editor().doc!;

  beforeEach(() => load(withGap(107)));

  it("adds, resizes and removes a filler, each as one undoable step", () => {
    const [choice] = only(gapFindings(ctx, doc())).choices!;
    expect(editor().editRow(choice.edits[0])).toBe(true);
    const id = only(fillersOf(doc())).id;
    expect(editor().selection).toEqual({ kind: "cabinet", id });
    expect(editor().editRow({ type: "resize", id, widthMm: 57 })).toBe(true);
    expect(only(fillersOf(doc())).config.width).toBe(57);
    editor().undo();
    expect(only(fillersOf(doc())).config.width).toBe(107);
    editor().deleteSelected();
    expect(fillersOf(doc())).toEqual([]);
    editor().undo();
    editor().undo();
    expect(fillersOf(doc())).toEqual([]);
    expect(editor().past).toHaveLength(0);
  });

  it("makes the filler follow the cabinet beside it", () => {
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    const neighbour = doc().cabinets[3].id;
    expect(editor().editConfig(neighbour, (c) => void (c.width -= 20))).not.toBe(false);
    expect(only(fillersOf(doc())).config.width).toBe(127);
    expect(validateLayout(ctx, doc())).toEqual([]);
    editor().setCabinetFinish(neighbour, ["front", "door"], { materialId: "preview:oak" });
    expect(only(fillersOf(doc())).config.materials.front).toBe("preview:oak");
  });

  it("turns the gaps of an old, unpublished kitchen into fillers once", () => {
    const old = withGap(45, {}, true);
    expect(needsFillerUpgrade(old)).toBe(true);
    load(old);
    expect(fillersOf(doc())).toEqual([]);

    load(old, { upgradeFillers: true });
    expect(only(fillersOf(doc())).config.width).toBe(45);
    expect(needsFillerUpgrade(doc())).toBe(false);
    expect(editor().revision).toBe(1);
    editor().undo();
    expect(fillersOf(doc())).toEqual([]);
    // Saved without them, it is not asked again.
    expect(upgradeFillers(ctx, doc(), { makeId })).toBeNull();
  });

  it("marks an old kitchen with nothing to fill, so a filler deleted later stays away", () => {
    for (const mm of [10, 200]) {
      load(withGap(mm, {}, true), { upgradeFillers: true });
      expect(fillersOf(doc())).toEqual([]);
      expect(needsFillerUpgrade(doc())).toBe(false);
      expect([editor().revision, editor().past.length]).toEqual([0, 0]);
    }
    editor().load({ ...room, roomType: "bedroom" }, { cabinets: withGap(45, {}, true).cabinets.map((cabinet) => ({ cabinet, updatedAt: "t" })), countertops: [], unplaced: [] }, true, room.projectId, PREVIEW_CATALOG, { upgradeFillers: true });
    expect(fillersOf(doc())).toEqual([]);
  });

  it("keeps a filler as wide as the user asked for, also above 150 mm", () => {
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    const id = only(fillersOf(doc())).id;
    for (const widthMm of [200, 260, 60]) {
      expect(editor().editRow({ type: "resize", id, widthMm })).toBe(true);
      expect(only(fillersOf(doc()))).toMatchObject({ id, config: { width: widthMm } });
      expect(editor().selection).toEqual({ kind: "cabinet", id });
    }
  });

  it("keeps the worktop up to the wall when a filler comes or goes", () => {
    editor().regenerateCountertops();
    const top = () => only(doc().countertops);
    editor().editCountertop(top().id, (t) => ({ ...t, overhang: { ...t.overhang, right: 107 } }));
    const reach = () => top().lengthMm + top().overhang.right;
    expect(reach()).toBe(LENGTH);
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    expect([top().lengthMm, top().overhang.right]).toEqual([LENGTH, 0]);
    editor().deleteSelected();
    expect(fillersOf(doc())).toEqual([]);
    expect([top().lengthMm, top().overhang.right]).toEqual([LENGTH - 107, 107]);
    expect(validateLayout(ctx, doc())).toEqual([]);

    const old = { ...doc(), cabinets: doc().cabinets.map((c) => ({ ...c, config: { ...c.config, fillersVersion: undefined } })) };
    editor().load(room, { cabinets: old.cabinets.map((cabinet) => ({ cabinet, updatedAt: "t" })), countertops: old.countertops.map((countertop) => ({ countertop, updatedAt: "t" })), unplaced: [] }, true, room.projectId, PREVIEW_CATALOG, { upgradeFillers: true });
    expect(fillersOf(doc())).toHaveLength(1);
    expect(reach()).toBe(LENGTH);
  });

  it("does not take the worktop along when the cabinet beside the filler goes too", () => {
    editor().regenerateCountertops();
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    editor().select({ kind: "cabinet", id: doc().cabinets[3].id });
    editor().deleteSelected();
    expect(fillersOf(doc())).toEqual([]);
    expect(only(doc().countertops)).toMatchObject({ lengthMm: 2400, overhang: { right: 0 } });
  });

  it("cuts the filler to the new gap when the walls change", () => {
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    const resized = (mm: number) => roomContext({ ...room, walls: kitchenRoom(LENGTH + mm, 2600, { openings: [], water: false }).walls });
    editor().setRoom(resized(-20));
    expect(only(fillersOf(doc())).config.width).toBe(87);
    expect(validateLayout(editor().room!, doc())).toEqual([]);
    // More than half of the strip is gone: still the same filler.
    editor().setRoom(resized(-80));
    expect(only(fillersOf(doc())).config.width).toBe(27);
    editor().setRoom(resized(0));
    expect(only(fillersOf(doc())).config.width).toBe(107);
    editor().setRoom(resized(-95));
    expect(fillersOf(doc())).toEqual([]);
    expect(validateLayout(editor().room!, doc())).toEqual([]);
    load(withGap(107));
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    editor().setRoom(resized(100));
    expect(fillersOf(doc())).toEqual([]);
    expect(only(gapFindings(editor().room!, doc())).message).toContain("Mbeten 207 mm");
  });

  it("sees a stored filler as unchanged and ignores paint on it", () => {
    editor().editRow(gapFindings(ctx, doc())[0].choices![0].edits[0]);
    const saved = doc().cabinets.map((c) => ({ ...c, config: cabinetConfigSchema.parse(JSON.parse(JSON.stringify(c.config))) as CabinetConfig }));
    load({ ...doc(), cabinets: saved });
    const filler = only(fillersOf(doc()));
    expect(editor().apply((d) => ({ ...d, cabinets: d.cabinets.map((c) => (c.id === filler.id ? { ...c, name: "Tjetër" } : c)) }))).toBe(false);
    expect(editor().past).toHaveLength(0);
    editor().setMaterialSelection([{ kind: "part", id: filler.id, part: "front" }]);
    expect(editor().applyMaterialToSelection("preview:oak")).toEqual({ applied: 0, skipped: 1 });
  });
});

describe("in the workshop", () => {
  const oak = { front: "lis", body: "trup" };
  const layout = fill(kitchen([45, 945, 1845].map((s) => ({ kind: "door", s, width: 900 })), { materialDefaults: oak }));
  const wall = only(fillersOf(layout));
  const result = generateManufacturing(manufacturing(layout));

  it("is its own component with a filler, a batten and four screws", () => {
    const component = only(buildComponents(result, new Map()).filter((c) => c.id === wall.id));
    expect([component.code, component.name]).toEqual(["M1", "Mbushës te muri A · 55 mm"]);
    expect(component.parts.map((p) => [p.type, p.quantity])).toEqual([["filler", 1], ["filler_batten", 1]]);
    // 55 mm with its band on one long edge: the saw cuts 54.
    expect(component.parts[0]).toMatchObject({ width: 54, materialId: "lis", grainLocked: true, note: "Prite sipas murit" });
    expect(component.parts[1]).toMatchObject({ width: 60, materialId: "trup", edges: [], note: null });
    expect(componentHardware(result.hardware, wall.id).map((h) => [h.category, h.quantity])).toEqual([["screw", 4]]);
  });

  it("uses the workshop's number of screws", () => {
    const settings = { ...DEFAULT_MANUFACTURING_SETTINGS, hardware: { ...DEFAULT_MANUFACTURING_SETTINGS.hardware, fillerScrews: { quantity: 6 } } };
    expect(componentHardware(generateManufacturing(manufacturing(layout, settings)).hardware, wall.id)[0].quantity).toBe(6);
  });

  it("is cut from the front board without being turned", () => {
    const strip = result.parts.find((p) => p.type === "filler")!;
    const plan = only(result.cuttingPlans.filter((p) => p.materialId === "lis"));
    const placed = plan.boards.flatMap((b) => b.placements).filter((p) => p.pieceId === strip.id);
    expect(placed).toHaveLength(1);
    expect(placed[0].rotated).toBe(false);
  });

  it("is counted apart from the cabinets, also on the offer", () => {
    expect(result.summary).toMatchObject({ cabinets: 3, fillers: 1 });
    expect(includedLines(result, { cabinets: [] })).toContain("1 mbushës");
    expect(generateManufacturing(manufacturing(withoutFillers(layout))).summary.fillers).toBeUndefined();
  });

  it("names the materials of fronts and bodies on the offer", () => {
    const bare = generateManufacturing(manufacturing(withoutFillers(layout)));
    expect(includedLines(bare, { cabinets: [] })).toEqual(expect.arrayContaining(["Frontet: lis", "Trupi: trup"]));

    // The plinth is a board of its own, not the material of the bodies.
    const input = manufacturing(withoutFillers(layout));
    input.catalog.materials.push(board("antracit", 18));
    for (const c of input.cabinets) {
      c.roomMaterials = { ...c.roomMaterials, plinth: "antracit" };
      c.config = { ...(c.config as CabinetConfig), base: { ...(c.config as CabinetConfig).base, type: "plinth" } };
    }
    const dark = generateManufacturing(input);
    expect(dark.parts.some((p) => p.type === "plinth" && p.materialId === "antracit")).toBe(true);
    expect(includedLines(dark, { cabinets: [] })).toContain("Trupi: trup");
  });

  describe("screws from the supplier list", () => {
    const article = (code: string, name: string, extra: Partial<PriceItem> = {}): PriceItem => ({ code, name, category: "tjeter", unit: "pcs", price: "0.03", attrs: {}, ...extra });
    const right = article("V30", "Vidë druri 4x30");
    const others = [
      article("V16", "Vida 3.5x16"), article("V50", "Vida 4x50"), article("V35", "Vida 4x35"), article("DV", "Vida doreze M4x30"), article("K", "Konfirmat 7x50"),
      article("BOX", "Vida 4x30 kuti", { unit: "set", price: "9.00" }), article("D", "Dorezë 30 mm", { category: "doreza" }),
    ];
    const withList = (priceList: PriceItem[]) => generateManufacturing({ ...manufacturing(layout), priceList });
    const screwLine = (r: ReturnType<typeof withList>) => only(r.bom.filter((b) => b.category === "screw"));

    it("takes the wood screw that fits two boards, by the piece", () => {
      expect(woodScrew([...others, right])).toBe(right);
      expect(woodScrew(others)?.code).toBe("V35");
      expect(woodScrew([article("A", "Vida druri 4x60mm"), article("B", "Vida druri 4x16mm"), article("C", "Vida druri 4x30mm", { price: null })])?.code).toBe("C");
      expect(woodScrew(others.filter((o) => o.code !== "V35"))).toBeUndefined();
      expect([unitOf("kuti", "tjeter"), unitOf("copë", "tjeter")]).toEqual(["set", "pcs"]);
    });

    it("prices them on the offer", () => {
      const made = withList([...others, right]);
      expect(screwLine(made)).toMatchObject({ itemId: "list:V30", name: "Vidë druri 4x30", quantity: 4 });
      const config: PricingConfig = { currency: "EUR", marginPct: "0", laborHourlyRate: null, laborMinutesPerPart: null, laborMinutesPerCabinet: null, installationPerCabinet: null, installationPerCountertop: null, transportCost: null, includeInstallation: false, includeTransport: false, extras: [] };
      const { lines } = generateQuotationLines(made, [{ id: "p1", materialId: null, hardwareId: "list:V30", unit: "pcs", unitCost: "0.03", currency: "EUR" }], config);
      expect(lines.find((l) => l.description === "Vidë druri 4x30")).toMatchObject({ quantity: "4.000", unitPrice: "0.03" });
      expect(generateQuotationLines(result, [], config).lines.some((l) => l.description.startsWith("Vid"))).toBe(false);
    });

    it("says so when the list has none, without a line on the offer", () => {
      const made = withList(others.filter((o) => o.code !== "V35"));
      expect(screwLine(made).itemId).toBe(FILLER_SCREWS_ID);
      expect(only(made.issues.filter((i) => i.materialId === FILLER_SCREWS_ID))).toMatchObject({ code: "hardware_unpriced", severity: "warning" });
    });
  });
});

describe("approved designs", () => {
  it("adding a filler changes the design", () => {
    const before = withGap(45);
    const after = fill(before);
    expect(manufacturingInputHash(manufacturing(after))).not.toBe(manufacturingInputHash(manufacturing(before)));

    const snapshot = (l: LayoutDocument): DesignSnapshot => ({
      rooms: [{ room: { id: room.id }, countertops: [], furniture: l.cabinets.map((c) => ({ id: c.id, name: c.name, width_mm: c.config.width, height_mm: c.config.height, depth_mm: c.config.depth, config: c.config })) }],
    });
    const { changes } = diffDesignVersions(snapshot(before), snapshot(after));
    expect(only(changes)).toMatchObject({ kind: "added", part: "Mbushës te muri A · 55 mm" });
    expect(diffDesignVersions(snapshot(after), snapshot(after)).changes).toEqual([]);
  });

  it("is saved with the furniture", () => {
    const layout = fill(withGap(45));
    const payload = buildSavePayload({ doc: layout, baseline: { cabinets: {}, countertops: {}, objects: {} } });
    expect(JSON.stringify(payload)).toContain("base_filler");
  });
});
