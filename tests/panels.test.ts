import { describe, expect, it } from "vitest";

import { generateCabinet, isPanel, type CabinetConfig } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingInput, type ManufacturingMaterial } from "@/engines/manufacturing";
import { withAutoCountertops } from "@/features/furniture/editor/auto-countertops";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { objectsOf } from "@/features/furniture/layout/objects";
import { cabinetBox, countertopBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { includedLines } from "@/features/quotations/manual";
import { assemblySteps, stepNeeds } from "@/features/workshop/logic/assembly";
import { buildComponents, componentHardware } from "@/features/workshop/logic/parts";
import { kitchenConfig, placedCabinet, upperConfig, type CabinetKind } from "@/lib/kitchen/cabinets";
import { editKitchen, type KitchenEdit } from "@/lib/kitchen/edit";
import { fillGaps, followFillers, upgradeFillers } from "@/lib/kitchen/fillers";
import { dishwasherAt, withWorktops } from "@/lib/kitchen/fittings";
import { itemBehind, panelChoices } from "@/lib/kitchen/panels";
import { freeFrame, placementAt, wallRunFrame } from "@/lib/kitchen/run-frame";
import { isEditedByHand, kitchenSignature } from "@/lib/kitchen/signature";
import { kitchenSummary } from "@/lib/kitchen/summary";
import { findUnit, kitchenRuns } from "@/lib/kitchen/units";
import { wallView } from "@/lib/kitchen/wall-view";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(4000, 3600, { openings: [], water: false });
const ctx = roomContext(room);
const frame = wallRunFrame(ctx.frames[0]);
const makeId = idFactory();

type Item = { kind: CabinetKind | "upper" | "dishwasher"; s: number; width: number; patch?: Partial<CabinetConfig> };

function kitchen(items: Item[], f = frame): { layout: LayoutDocument; ids: string[] } {
  const ids = items.map(() => makeId());
  const cabinets = items.flatMap(({ kind, s, width, patch }, i) => {
    if (kind === "dishwasher") return [];
    const made = kind === "upper" ? upperConfig(ids[i], width, 720, null) : kitchenConfig(kind, ids[i], width, { baseHeightMm: 880, ceilingMm: room.ceilingHeightMm });
    return [placedCabinet({ ...made, ...patch }, `Kutia ${i}`, placementAt(f, s, kind === "upper" ? 1400 : 0))];
  });
  const objects = items.flatMap(({ kind, s }, i) => (kind === "dishwasher" ? [dishwasherAt(ids[i], placementAt(f, s))] : []));
  return { layout: withWorktops(ctx, { projectId: room.projectId, roomId: room.id, cabinets, countertops: [], objects }, makeId), ids };
}

const panelsOf = (layout: LayoutDocument) => layout.cabinets.filter((c) => isPanel(c.config));
const only = <T>(list: readonly T[]): T => {
  expect(list).toHaveLength(1);
  return list[0];
};
const edit = (layout: LayoutDocument, change: KitchenEdit) => {
  const next = editKitchen(ctx, layout, change, makeId);
  expect(next, JSON.stringify(change)).not.toBeNull();
  expect(validateLayout(ctx, next!.layout)).toEqual([]);
  return next!.layout;
};
const withEnd = (layout: LayoutDocument, id: string, side: "left" | "right" = "right") => edit(layout, { type: "panel", id, side, on: true });
const partsOf = (c: PlacedCabinet) => {
  const made = generateCabinet(c.config);
  if (!made.ok) throw new Error(made.errors[0].message);
  return made.cabinet.parts;
};
const banded = (part: ReturnType<typeof partsOf>[number]) => part.edges.filter((e) => e.band).map((e) => e.position).sort();

const ROW: Item[] = [{ kind: "door", s: 1000, width: 600 }, { kind: "drawer", s: 1600, width: 600 }];
const WITH_DISHWASHER: Item[] = [{ kind: "door", s: 1000, width: 600 }, { kind: "dishwasher", s: 1600, width: 600 }, { kind: "drawer", s: 2200, width: 600 }];

describe("end panel", () => {
  it("covers a base cabinet from the floor to the top and over the fronts, in the material of the fronts", () => {
    const { layout, ids } = kitchen([{ ...ROW[0] }, { ...ROW[1], patch: { materials: { ...kitchenConfig("drawer", "x", 600, { baseHeightMm: 880, ceilingMm: 2600 }).materials, drawerFront: "lis" } } }]);
    const panel = only(panelsOf(withEnd(layout, ids[1])));
    const part = only(partsOf(panel));
    const beside = cabinetBox(layout.cabinets[1]);
    expect(part).toMatchObject({ type: "end_panel", length: 880, width: 578, thickness: 18, materialId: "lis", grain: "length" });
    expect(banded(part)).toEqual(["front"]);
    const box = cabinetBox(panel);
    expect([box.widthMm, box.depthMm, box.bottomMm, box.topMm]).toEqual([18, beside.depthMm, 0, 880]);
    expect(panel.name).toBe("Panel anësor djathtas te muri A");
  });

  it("covers upper and tall cabinets, each with its own visible edges", () => {
    const upper = kitchen([{ kind: "upper", s: 1000, width: 600 }]);
    const hanging = only(panelsOf(withEnd(upper.layout, upper.ids[0], "left")));
    expect(hanging.placement.elevationMm).toBe(1400);
    expect(only(partsOf(hanging)).length).toBe(720);
    expect(banded(only(partsOf(hanging)))).toEqual(["bottom", "front", "top"]);

    const tall = kitchen([{ kind: "tall", s: 1000, width: 600 }]);
    const high = only(panelsOf(withEnd(tall.layout, tall.ids[0])));
    expect(only(partsOf(high)).length).toBe(tall.layout.cabinets[0].config.height);
    expect(banded(only(partsOf(high)))).toEqual(["front", "top"]);
  });

  it("carries the worktop", () => {
    const { layout, ids } = kitchen(ROW);
    const next = withEnd(layout, ids[1]);
    expect(countertopBox(only(next.countertops)).widthMm - countertopBox(only(layout.countertops)).widthMm).toBe(18);
  });

  it("is offered only on the free ends of a row", () => {
    const { layout, ids } = kitchen(ROW);
    const sides = (l: LayoutDocument, id: string) => panelChoices(ctx, l, id).map((c) => c.side);
    expect(ids.map((id) => sides(layout, id))).toEqual([["left"], ["right"]]);
    // At the wall, and where a filler belongs.
    const atWall = kitchen([{ kind: "door", s: 0, width: 600 }, { kind: "door", s: 3200, width: 600 }]);
    expect(atWall.ids.map((id) => sides(atWall.layout, id))).toEqual([["right"], ["left"]]);
  });

  it("can be put on and taken off once", () => {
    const { layout, ids } = kitchen(ROW);
    const on = withEnd(layout, ids[1]);
    expect(editKitchen(ctx, on, { type: "panel", id: ids[1], side: "right", on: true }, makeId)).toBeNull();
    const off = edit(on, { type: "panel", id: ids[1], side: "right", on: false });
    expect(off.cabinets).toEqual(layout.cabinets);
    expect(off.countertops[0].lengthMm).toBe(layout.countertops[0].lengthMm);
    expect(edit(on, { type: "remove", id: only(panelsOf(on)).id }).cabinets).toHaveLength(2);
  });

  it("stays at the end of the row when the row changes", () => {
    const { layout, ids } = kitchen(ROW);
    const on = withEnd(layout, ids[1]);
    const id = only(panelsOf(on)).id;
    const endOf = (l: LayoutDocument) => {
      const run = kitchenRuns(ctx, l).find((r) => r.level === "base")!;
      const view = wallView(ctx, l, [run], run.frame);
      const panel = only(view.units.filter((u) => u.cabinet?.config.filler?.kind === "end"));
      expect(panel.unit.id).toBe(id);
      expect(panel.unit.s).toBe(Math.max(...run.units.map((u) => u.s + u.widthMm)));
    };
    for (const change of [
      { type: "resize", id: ids[1], widthMm: 800 },
      { type: "duplicate", id: ids[1] },
      { type: "remove", id: ids[1] },
      { type: "move", id: ids[1], toIndex: 0 },
      { type: "kind", id: ids[1], kind: "dishwasher" },
    ] as KitchenEdit[]) endOf(edit(on, change));
  });

  it("goes when the row reaches the wall", () => {
    const { layout, ids } = kitchen([{ kind: "door", s: 2600, width: 600 }, { kind: "door", s: 3200, width: 400 }]);
    const on = withEnd(layout, ids[1]);
    expect(panelsOf(edit(on, { type: "resize", id: ids[1], widthMm: 800, edge: "right" }))).toEqual([]);
  });

  it("stands at the end of an island and beside a dishwasher at its end", () => {
    const island = freeFrame({ x: 1000, y: 2000 }, frame.rotationDeg, 0);
    const { layout, ids } = kitchen([{ kind: "door", s: 0, width: 600 }, { kind: "dishwasher", s: 600, width: 600 }], island);
    const both = withEnd(withEnd(layout, ids[0], "left"), ids[1], "right");
    expect(panelsOf(both).map((p) => p.name).sort()).toEqual(["Panel anësor djathtas te ishulli", "Panel anësor majtas te ishulli"]);
    expect(only(both.countertops).lengthMm).toBe(1236);
    expect(panelsOf(edit(both, { type: "resize", id: ids[0], widthMm: 800 }))).toHaveLength(2);
  });

  it("takes the new colour of its cabinet, and stays away once deleted in the editor", () => {
    const { layout, ids } = kitchen(ROW);
    const on = withEnd(layout, ids[1]);
    const painted = { ...on, cabinets: on.cabinets.map((c) => (c.id === ids[1] ? { ...c, config: { ...c.config, materials: { ...c.config.materials, drawerFront: "blu" } } } : c)) };
    expect(only(panelsOf(followFillers(ctx, on, painted, { makeId }))).config.materials.front).toBe("blu");
    const deleted = { ...on, cabinets: on.cabinets.filter((c) => !isPanel(c.config)) };
    expect(panelsOf(followFillers(ctx, on, deleted, { makeId }))).toEqual([]);
  });
});

describe("dishwasher front", () => {
  it("comes with a new dishwasher, as high and as thick as the fronts beside it", () => {
    const { layout } = kitchen(WITH_DISHWASHER);
    const next = fillGaps(ctx, layout, { makeId });
    expect(validateLayout(ctx, next)).toEqual([]);
    const front = only(panelsOf(next));
    const part = partsOf(front).find((p) => p.type === "dishwasher_front")!;
    const door = partsOf(layout.cabinets[0]).find((p) => p.type === "door")!;
    expect([part.length, part.width, part.thickness, part.position.y, part.position.z]).toEqual([door.length, door.width, door.thickness, door.position.y, door.position.z]);
    expect(banded(part)).toEqual(["bottom", "left", "right", "top"]);
    expect(only(next.countertops).lengthMm).toBe(1800);
  });

  it("has the handle of the cabinets beside it", () => {
    const handle = { type: "bar", length: 160, auto: false } as CabinetConfig["handle"];
    const { layout } = kitchen(WITH_DISHWASHER.map((i) => ({ ...i, patch: { handle } })));
    const front = only(panelsOf(fillGaps(ctx, layout, { makeId })));
    expect(partsOf(front).filter((p) => p.type === "handle")).toHaveLength(1);
  });

  it("is added for a new dishwasher only, moves with it and goes with it", () => {
    const { layout, ids } = kitchen(WITH_DISHWASHER);
    // One that had none stays without.
    expect(panelsOf(edit(layout, { type: "resize", id: ids[0], widthMm: 500 }))).toEqual([]);
    const on = edit(layout, { type: "panel", id: ids[1], side: "front", on: true });
    const moved = edit(on, { type: "move", id: ids[1], toIndex: 2 });
    const at = objectsOf(moved).find((o) => o.id === ids[1])!.placement;
    const front = only(panelsOf(moved)).placement;
    expect([front.xMm, front.yMm]).toEqual([at.xMm, at.yMm]);
    expect(panelsOf(edit(on, { type: "remove", id: ids[1] }))).toEqual([]);
    expect(panelsOf(edit(kitchen(ROW).layout, { type: "insert", runKey: `${frame.wallId}:base`, s: 2200, widthMm: 600, kind: "dishwasher" }))).toHaveLength(1);
  });

  it("is not added to a kitchen from before fillers were parts", () => {
    const { layout } = kitchen(WITH_DISHWASHER);
    const old = { ...layout, cabinets: layout.cabinets.map((c) => ({ ...c, config: { ...c.config, fillersVersion: undefined } })) };
    expect(panelsOf(upgradeFillers(ctx, old, { makeId })!.filled)).toEqual([]);
  });

  it("is drawn as the dishwasher itself", () => {
    const { layout, ids } = kitchen(WITH_DISHWASHER);
    const next = fillGaps(ctx, layout, { makeId });
    const runs = kitchenRuns(ctx, next);
    const view = wallView(ctx, next, runs, frame);
    expect(view.units).toHaveLength(3);
    expect(view.units.find((u) => u.unit.id === ids[1])!.cabinet).toBe(only(panelsOf(next)));
    expect(findUnit(runs, only(panelsOf(next)).id)).toBeNull();
  });
});

describe("around the kitchen", () => {
  it("leaves no worktop over the floor when a dishwasher goes with its front, or a panel is taken off", () => {
    const { layout, ids } = kitchen([ROW[0], { kind: "dishwasher", s: 1600, width: 600 }]);
    const on = edit(layout, { type: "panel", id: ids[1], side: "front", on: true });
    const gone = followFillers(ctx, on, { ...on, objects: [] }, { makeId });
    expect(countertopBox(only(withAutoCountertops(on, gone, makeId).countertops)).widthMm).toBe(600);
    const ended = withEnd(layout, ids[1]);
    const bare = { ...ended, cabinets: ended.cabinets.filter((c) => !isPanel(c.config)) };
    expect(countertopBox(only(withAutoCountertops(ended, bare, makeId).countertops)).widthMm).toBe(countertopBox(only(layout.countertops)).widthMm);
  });

  it("counts as work done by hand", () => {
    const { layout, ids } = kitchen(ROW);
    const signature = kitchenSignature(layout);
    expect(isEditedByHand(withEnd(layout, ids[1]), signature)).toBe(true);
  });

  it("gives a dishwasher added in the editor its front, and picks the machine through it", () => {
    const { layout, ids } = kitchen(WITH_DISHWASHER);
    const without = { ...layout, objects: [] };
    const next = followFillers(ctx, without, layout, { makeId, addFronts: true });
    const front = only(panelsOf(next));
    expect(itemBehind(next, front.id)).toBe(ids[1]);
    expect(itemBehind(next, ids[0])).toBe(ids[0]);
  });

  it("stays at its row when the last cabinet is carried to another wall", () => {
    const { layout, ids } = kitchen(ROW);
    const on = withEnd(layout, ids[1]);
    const other = wallRunFrame(ctx.frames[1]);
    const carried = { ...on, cabinets: on.cabinets.map((c) => (c.id === ids[1] ? { ...c, placement: placementAt(other, 1200) } : c)) };
    const panel = only(panelsOf(followFillers(ctx, on, carried, { makeId })));
    expect(panel.placement).toMatchObject(placementAt(frame, 1600));
  });

  it("needs more room than a gap that gets closed", () => {
    const sides = (gapMm: number) => {
      const { layout, ids } = kitchen([{ kind: "door", s: frame.lengthMm - gapMm - 600, width: 600 }]);
      return panelChoices(ctx, layout, ids[0]).map((c) => c.side);
    };
    expect(sides(310)).toEqual(["left"]);
    expect(sides(330)).toEqual(["left", "right"]);
  });
});

describe("in the workshop", () => {
  const board = (id: string): ManufacturingMaterial => ({ id, name: id, productCode: id, category: "melamine", thicknessMm: 18, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: 10, source: "database" });
  const handle = { type: "bar", length: 160, auto: false } as CabinetConfig["handle"];
  const made = kitchen(WITH_DISHWASHER.map((i) => ({ ...i, patch: { handle } })));
  const layout = withEnd(fillGaps(ctx, made.layout, { makeId }), made.ids[2]);
  const input: ManufacturingInput = {
    project: { id: "p", name: "Kuzhina", code: null, version: 1 },
    cabinets: layout.cabinets.map((c) => ({ instanceId: c.id, name: c.name, config: c.config, engineVersion: 1, roomMaterials: { front: "lis", body: "trup" } })),
    countertops: [],
    catalog: { materials: [board("lis"), board("trup")], hardware: [] },
    settings: DEFAULT_MANUFACTURING_SETTINGS,
  };
  const result = generateManufacturing(input);
  const components = buildComponents(result, new Map());
  const [end, front] = (["end", "dishwasher"] as const).map((kind) => layout.cabinets.find((c) => c.config.filler?.kind === kind)!);

  it("cuts and bands every panel", () => {
    for (const c of [end, front]) {
      const component = only(components.filter((x) => x.id === c.id));
      expect(component.code).toMatch(/^P\d$/);
      const part = only(component.parts);
      expect(part.materialId).toBe("lis");
      expect(part.edges.length).toBe(c === end ? 1 : 4);
      expect(result.cuttingPlans.flatMap((p) => p.boards.flatMap((b) => b.placements)).some((p) => part.partIds.includes(p.pieceId))).toBe(true);
    }
  });

  it("has an assembly step with its part and its hardware", () => {
    for (const c of [end, front]) {
      const component = components.find((x) => x.id === c.id)!;
      const hardware = componentHardware(result.hardware, c.id);
      expect(hardware.map((h) => [h.category, h.quantity])).toEqual(c === end ? [["screw", 4]] : [["handle", 1]]);
      const step = only(assemblySteps({ category: "base", types: new Set(partsOf(c).map((p) => p.type)), groovedBack: false }));
      const needs = stepNeeds(step, component.parts, hardware);
      expect(needs.parts).toEqual(component.parts);
      expect(needs.hardware).toEqual(hardware);
    }
  });

  it("is counted apart, also on the offer", () => {
    expect(result.summary).toMatchObject({ cabinets: 2, panels: 2 });
    expect(result.summary.fillers).toBeUndefined();
    expect(kitchenSummary(layout)).toMatchObject({ base: 2, fillers: 0 });
    expect(includedLines(result, { cabinets: [] })).toEqual(expect.arrayContaining(["1 panel anësor", "Fronti i pjatalarëses"]));
  });
});
