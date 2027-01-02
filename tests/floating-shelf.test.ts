import { describe, expect, it } from "vitest";

import { createDefaultConfig, generateCabinet, section, type CabinetConfig } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingInput, type ManufacturingMaterial } from "@/engines/manufacturing";
import { partName } from "@/features/furniture/engine-text";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { kitchenFront } from "@/features/portal/front-view";
import { includedLines } from "@/features/quotations/manual";
import { assemblySteps, stepNeeds } from "@/features/workshop/logic/assembly";
import { buildComponents, componentHardware } from "@/features/workshop/logic/parts";
import { adviseKitchen } from "@/lib/kitchen/advise";
import { kitchenConfig, placedCabinet, upperConfig } from "@/lib/kitchen/cabinets";
import { editKitchen } from "@/lib/kitchen/edit";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { withWorktops } from "@/lib/kitchen/fittings";
import { makeItem } from "@/lib/kitchen/library-item";
import { panelChoices } from "@/lib/kitchen/panels";
import { dropPlace, placeItem } from "@/lib/kitchen/places";
import { placementAt, wallRunFrame } from "@/lib/kitchen/run-frame";
import { carriedBy } from "@/lib/kitchen/second-row";
import { kitchenRuns } from "@/lib/kitchen/units";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(4000, 3600, { openings: [], water: false });
const ctx = roomContext(room);
const frame = wallRunFrame(ctx.frames[0]);
const makeId = idFactory();
const config = (patch: Partial<CabinetConfig> = {}): CabinetConfig => ({ ...createDefaultConfig("wall_floating_shelf", "s"), ...patch });
const two = { height: 400, sections: [section({ front: "open", shelfCount: 2 })] };
const made = (c: CabinetConfig) => {
  const result = generateCabinet(c);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.cabinet;
};
const codes = (patch: Partial<CabinetConfig>) => {
  const result = generateCabinet(config(patch));
  return result.ok ? [] : result.errors.map((e) => e.code);
};

describe("floating shelf", () => {
  it("is two boards glued on each other, banded once on the visible edges", () => {
    const { parts, dimensions } = made(config());
    expect(dimensions.external).toEqual({ width: 900, height: 36, depth: 250 });
    expect(parts.map((p) => [p.position.y, p.length, p.width, p.thickness])).toEqual([[0, 900, 250, 18], [18, 900, 250, 18]]);
    expect(parts.map((p) => p.edges.filter((e) => e.band).map((e) => e.position).sort())).toEqual([[], ["front", "left", "right"]]);
    for (const p of parts) expect(partName(p.name)).not.toBe(p.name);
    // Glued first and banded as one: both are cut to the same size.
    expect(parts.map((p) => [p.cutLength, p.cutWidth])).toEqual([[898, 249], [898, 249]]);
  });

  it("hangs the highest of several at the full height", () => {
    const { parts } = made(config(two));
    expect(parts.map((p) => p.position.y)).toEqual([0, 18, 364, 382]);
  });

  it("refuses heights and numbers that cannot be made", () => {
    expect(codes({ height: 50 })).toEqual(["floating_shelf_height"]);
    expect(codes({ ...two, height: 200 })).toEqual(["floating_shelf_height"]);
    expect(codes({ sections: [section({ front: "open", shelfCount: 0 })] })).toEqual(["floating_shelf_count"]);
  });
});

describe("floating shelf in a kitchen", () => {
  const base = placedCabinet(kitchenConfig("door", makeId(), 600, { baseHeightMm: 880, ceilingMm: room.ceilingHeightMm }), "Dyer 60", placementAt(frame, 0));
  const upper = placedCabinet(upperConfig(makeId(), 600, 720, null), "Lart 60", placementAt(frame, 0, 1400));
  const before: LayoutDocument = withWorktops(ctx, { projectId: room.projectId, roomId: room.id, cabinets: [base, upper], countertops: [], objects: [] }, makeId);
  const placed = placeItem(ctx, before, { componentId: "raft-varur-2", widthMm: 900, heightMm: 400 }, { makeId, rules: DEFAULT_FILLER_RULES, prefer: frame.wallId })!;
  const shelf = placed.layout.cabinets.find((c) => c.config.type === "wall_floating_shelf")!;

  it("hangs beside the upper cabinets, at their lower edge, without filler or end panel", () => {
    expect(shelf.placement).toMatchObject({ xMm: 600, elevationMm: 1400 });
    expect(shelf.config).toMatchObject({ width: 900, height: 400, depth: 250 });
    expect(placed.layout.cabinets.filter((c) => c.config.filler)).toEqual([]);
    expect(panelChoices(ctx, placed.layout, shelf.id)).toEqual([]);
    expect(validateLayout(ctx, placed.layout)).toEqual([]);
  });

  it("changes only between its own widths, and goes away in one step", () => {
    expect(editKitchen(ctx, placed.layout, { type: "resize", id: shelf.id, widthMm: 700 }, makeId)).toBeNull();
    const wider = editKitchen(ctx, placed.layout, { type: "resize", id: shelf.id, widthMm: 1200 }, makeId)!;
    expect(wider.layout.cabinets.find((c) => c.id === shelf.id)!.config).toMatchObject({ width: 1200, height: 400 });
    expect(editKitchen(ctx, placed.layout, { type: "remove", id: shelf.id }, makeId)!.layout.cabinets).toHaveLength(2);
  });

  it("does not set the height of the next cabinet, nor take the height of the row", () => {
    const only = { ...placed.layout, cabinets: placed.layout.cabinets.filter((c) => c.id !== upper.id) };
    const door = placeItem(ctx, only, { componentId: "lart-1-dere", widthMm: 600, heightMm: 720 }, { makeId, rules: DEFAULT_FILLER_RULES, prefer: frame.wallId })!;
    expect(door.layout.cabinets.find((c) => c.id === door.selectId)!.config.height).toBe(720);
    // A saved shelf that came from the furniture editor has no component.
    const own = makeItem(ctx, before, { config: config(two), name: "Raft im" }, "own", frame, DEFAULT_FILLER_RULES)!;
    expect(own.config.height).toBe(400);
  });

  it("carries no second row", () => {
    const run = kitchenRuns(ctx, placed.layout).find((r) => r.level === "upper")!;
    expect(carriedBy(placed.layout, run, 1800)).toEqual([]);
    expect(carriedBy(placed.layout, run, 2120)).toEqual([[0, 600]]);
  });

  it("hangs after an end panel, which stays on its cabinet", () => {
    const withPanel = editKitchen(ctx, before, { type: "panel", id: upper.id, side: "right", on: true }, makeId)!.layout;
    const next = placeItem(ctx, withPanel, { componentId: "raft-varur", widthMm: 600, heightMm: 36 }, { makeId, rules: DEFAULT_FILLER_RULES, prefer: frame.wallId })!.layout;
    expect(next.cabinets.find((c) => c.config.type === "wall_floating_shelf")!.placement.xMm).toBe(618);
    expect(next.cabinets.filter((c) => c.config.filler?.kind === "end")).toHaveLength(1);
    expect(validateLayout(ctx, next)).toEqual([]);
    expect(adviseKitchen(ctx, next, makeId).filter((a) => a.id.startsWith("gap:") && a.id.includes("upper"))).toEqual([]);
  });

  it("makes room for the end panel when its cabinet gets wider", () => {
    const withPanel = editKitchen(ctx, before, { type: "panel", id: upper.id, side: "right", on: true }, makeId)!.layout;
    const row = placeItem(ctx, withPanel, { componentId: "raft-varur", widthMm: 600, heightMm: 36 }, { makeId, rules: DEFAULT_FILLER_RULES, prefer: frame.wallId })!.layout;
    const next = editKitchen(ctx, row, { type: "resize", id: upper.id, widthMm: 700 }, makeId)!.layout;
    expect(next.cabinets.find((c) => c.config.type === "wall_floating_shelf")!.placement.xMm).toBe(718);
    expect(next.cabinets.find((c) => c.config.filler?.kind === "end")!.placement.xMm).toBe(700);
  });

  it("moves the cabinet instead when the shelf hangs at the end of the wall", () => {
    const end = { ...before, cabinets: before.cabinets.map((c) => (c.id === upper.id ? { ...c, placement: placementAt(frame, 2782, 1400) } : c)) };
    const withPanel = editKitchen(ctx, end, { type: "panel", id: upper.id, side: "right", on: true }, makeId)!.layout;
    const row = editKitchen(ctx, withPanel, { type: "insert", runKey: `${frame.wallId}:base`, s: 3400, item: { componentId: "raft-varur", widthMm: 600, heightMm: 36 } }, makeId)!.layout;
    const next = editKitchen(ctx, row, { type: "resize", id: upper.id, widthMm: 700 }, makeId)!.layout;
    expect(next.cabinets.find((c) => c.config.type === "wall_floating_shelf")!.placement.xMm).toBe(3400);
    expect(next.cabinets.find((c) => c.id === upper.id)!.placement.xMm).toBe(2682);
    expect(next.cabinets.filter((c) => c.config.filler?.kind === "end")).toHaveLength(1);
  });

  it.each(["left", "right"] as const)("keeps the end panel when it is let go on the %s half of the cabinet", (side) => {
    const middle = { ...before, cabinets: before.cabinets.map((c) => (c.id === upper.id ? { ...c, placement: placementAt(frame, 1500, 1400) } : c)) };
    const withPanel = editKitchen(ctx, middle, { type: "panel", id: upper.id, side, on: true }, makeId)!.layout;
    const item = { componentId: "raft-varur", widthMm: 600, heightMm: 36 };
    const wall = { key: `${frame.wallId}:base`, frame };
    const s = dropPlace(ctx, withPanel, wall, item, side === "left" ? 1600 : 2000, DEFAULT_FILLER_RULES);
    const next = editKitchen(ctx, withPanel, { type: "insert", runKey: wall.key, s, item }, makeId)!.layout;
    expect(next.cabinets.filter((c) => c.config.type === "wall_floating_shelf")).toHaveLength(1);
    expect(next.cabinets.filter((c) => c.config.filler?.kind === "end").map((c) => c.config.filler!.side)).toEqual([side]);
    expect(validateLayout(ctx, next)).toEqual([]);
  });

  it("is never stretched to the ceiling", () => {
    const fix = adviseKitchen(ctx, placed.layout, makeId).find((a) => a.id === "ceiling")?.fix;
    expect(fix).toBeTruthy();
    expect(fix!.cabinets.find((c) => c.id === shelf.id)!.config.height).toBe(400);
  });

  it("is drawn as its boards in the client's picture", () => {
    const front = kitchenFront(room, placed.layout)!;
    expect(front.units.filter((u) => u.id.startsWith(shelf.id)).map((u) => [u.y, u.height])).toEqual([[-1436, 36], [-1800, 36]]);
  });

  it("goes to the cut list, hardware, assembly guide and offer without a missing part", () => {
    const board = (id: string): ManufacturingMaterial => ({ id, name: id, productCode: id, category: "melamine", thicknessMm: 18, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: 10, source: "database" });
    const input: ManufacturingInput = {
      project: { id: "p", name: "Kuzhina", code: null, version: 1 },
      cabinets: placed.layout.cabinets.map((c) => ({ instanceId: c.id, name: c.name, config: c.config, engineVersion: 1, roomMaterials: { front: "lis", body: "trup" } })),
      countertops: [],
      catalog: { materials: [board("lis"), board("trup")], hardware: [] },
      settings: DEFAULT_MANUFACTURING_SETTINGS,
    };
    const result = generateManufacturing(input);
    const component = buildComponents(result, new Map([[shelf.id, "wall"]])).find((c) => c.id === shelf.id)!;
    expect(component.pieces).toBe(4);
    expect(component.parts.every((p) => p.materialId === "lis" && p.note?.startsWith("Ngjiti"))).toBe(true);
    const hardware = componentHardware(result.hardware, shelf.id);
    expect(hardware.map((h) => [h.category, h.quantity])).toEqual([["shelf_support", 4]]);
    const steps = assemblySteps({ category: "wall", types: new Set(["floating_shelf"]), groovedBack: false });
    expect(steps).toHaveLength(1);
    const needs = stepNeeds(steps[0], component.parts, hardware);
    expect([needs.parts.length, needs.hardware.length]).toEqual([component.parts.length, 1]);
    expect(includedLines(result, input)).toEqual(expect.arrayContaining(["Kabinete: 2", "2 rafte të varura"]));
  });
});
