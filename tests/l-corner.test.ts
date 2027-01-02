import { describe, expect, it } from "vitest";

import { createDefaultConfig, generateCabinet, isLCorner, type CabinetConfig, type PartType } from "@/engines/cabinet";
import { L_CORNER_LEGS } from "@/engines/cabinet/l-corner";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingMaterial } from "@/engines/manufacturing";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { cabinetBox, countertopBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { kitchenConfig, placedCabinet, type CabinetKind } from "@/lib/kitchen/cabinets";
import { editKitchen } from "@/lib/kitchen/edit";
import { withWorktops } from "@/lib/kitchen/fittings";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { placeItem } from "@/lib/kitchen/places";
import { alongOf, placementAt, wallRunFrame } from "@/lib/kitchen/run-frame";
import { kitchenRuns, unitEnd } from "@/lib/kitchen/units";
import { baseCabinetSignature } from "@/features/furniture/editor/auto-countertops";
import { chooseHardware } from "@/lib/hardware/choose";
import { DEFAULT_CHOICE_RULES } from "@/lib/hardware/rules";
import { wallView } from "@/lib/kitchen/wall-view";
import { partName } from "@/features/furniture/engine-text";
import { notchedBoard, hasNotch } from "@/features/furniture/visualization/notched-board";
import { assemblySteps, stepNeeds } from "@/features/workshop/logic/assembly";
import { buildComponents, componentHardware } from "@/features/workshop/logic/parts";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(4000, 3600, { openings: [], water: false });
const ctx = roomContext(room);
const frames = ctx.frames.map(wallRunFrame);
const makeId = idFactory();

const config = (side: "left" | "right", patch: Partial<CabinetConfig> = {}): CabinetConfig => ({ ...createDefaultConfig("base_l_corner", "l"), blindCorner: { side, width: 900 }, ...patch });
const made = (c: CabinetConfig) => {
  const result = generateCabinet(c);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.cabinet;
};

type Item = { kind: CabinetKind; s: number; width: number; wall?: number; side?: "left" | "right" };
function kitchen(items: Item[]): LayoutDocument {
  const cabinets = items.map(({ kind, s, width, wall = 0, side }) => {
    const c = kitchenConfig(kind, makeId(), width, { baseHeightMm: 880, ceilingMm: room.ceilingHeightMm });
    return placedCabinet(side ? { ...c, blindCorner: { side, width: 600 } } : c, `${kind} ${width}`, placementAt(frames[wall], s));
  });
  return withWorktops(ctx, { projectId: room.projectId, roomId: room.id, cabinets, countertops: [], objects: [] }, makeId);
}
const insert = (layout: LayoutDocument, s: number, wall = 0) => editKitchen(ctx, layout, { type: "insert", runKey: `${frames[wall].wallId}:base`, s, item: { componentId: "kend-l", widthMm: 900 } }, makeId);
const board = (id: string): ManufacturingMaterial => ({ id, name: id, productCode: id, category: "melamine", thicknessMm: 18, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: 10, source: "database" });
const manufacture = (layout: LayoutDocument) =>
  generateManufacturing({
    project: { id: "p", name: "Kuzhina", code: null, version: 1 },
    cabinets: layout.cabinets.map((c) => ({ instanceId: c.id, name: c.name, config: c.config, engineVersion: 1, roomMaterials: { front: "lis", body: "trup" } })),
    countertops: [],
    catalog: { materials: [board("lis"), board("trup")], hardware: [] },
    settings: DEFAULT_MANUFACTURING_SETTINGS,
  });
const rows = (layout: LayoutDocument) => kitchenRuns(ctx, layout).map((r) => r.units.map((u) => [u.kind, u.s, unitEnd(u)]));
const slabs = (layout: LayoutDocument) => layout.countertops.map((t) => ({ length: t.lengthMm + t.overhang.left + t.overhang.right, depth: t.depthMm + t.overhang.front, rotation: t.placement.rotationDeg }));
/** Walls that meet wall 0 at its left and at its right end. */
const near = (s: number) => frames.findIndex((f, i) => i !== 0 && [0, f.lengthMm].some((at) => { const p = placementAt(f, at); const q = placementAt(frames[0], s); return Math.hypot(p.xMm - q.xMm, p.yMm - q.yMm) < 5; }));
const [LEFT, RIGHT] = [near(0), near(frames[0].lengthMm)];

describe("L-shaped corner cabinet", () => {
  it.each(["left", "right"] as const)("is one valid cabinet with its corner on the %s", (side) => {
    const cabinet = made(config(side));
    expect(cabinet.dimensions.external).toMatchObject({ width: 900, depth: 900 });
    const panels = cabinet.parts.filter((p) => p.kind === "panel");
    const count = (type: string) => panels.filter((p) => p.type === type).length;
    expect([count("bottom"), count("shelf"), count("back"), count("door"), count("rail_front"), count("rail_back")]).toEqual([1, 1, 2, 2, 2, 2]);
    expect(made(config(side, { base: { type: "legs", height: 100 } })).parts.filter((p) => p.type === "leg")).toHaveLength(L_CORNER_LEGS);
    expect(cabinet.parts.filter((p) => p.type === "handle")).toHaveLength(1);
    for (const p of cabinet.parts) for (const axis of ["x", "z"] as const) {
      expect(p.position[axis], p.key).toBeGreaterThanOrEqual(-0.01);
      expect(p.position[axis] + p.size[axis], p.key).toBeLessThanOrEqual(900.01);
    }
  });

  it("mirrors every part from one side to the other", () => {
    const at = (side: "left" | "right") => made(config(side)).parts.filter((p) => p.type !== "side_left" && p.type !== "side_right" && p.type !== "handle").map((p) => [p.key, Math.round(side === "left" ? p.position.x : 900 - p.position.x - p.size.x), Math.round(p.position.z), Math.round(p.size.x), Math.round(p.size.z)]);
    expect(at("right")).toEqual(at("left"));
  });

  it("bands the two edges of the cut-out of bottom and shelf", () => {
    for (const side of ["left", "right"] as const)
      for (const p of made(config(side)).parts.filter((x) => x.type === "bottom" || x.type === "shelf")) {
        expect(p.notch, p.key).toBeDefined();
        expect(p.edges.filter((e) => e.band).map((e) => e.position).sort(), p.key).toEqual(side === "left" ? ["front", "right"] : ["front", "left"]);
      }
  });

  it("has two hinges on the cabinet and two between the leaves", () => {
    const lines = chooseHardware(made(config("left")), { ...DEFAULT_CHOICE_RULES, hinges: DEFAULT_MANUFACTURING_SETTINGS.hardware.hinges }, []);
    expect(lines.filter((l) => l.slot === "hinge").map((l) => [l.quantity, l.partKeys])).toEqual([[2, ["door-fold"]], [2, ["door-body"]]]);
    expect(lines.find((l) => l.slot === "legs")?.quantity).toBe(L_CORNER_LEGS);
  });

  it("has one handle from the supplier list, on the free leaf", () => {
    const withBar = made(config("left", { handle: { type: "bar", length: 160, auto: false } as CabinetConfig["handle"] }));
    const lines = chooseHardware(withBar, { ...DEFAULT_CHOICE_RULES, hinges: DEFAULT_MANUFACTURING_SETTINGS.hardware.hinges }, []).filter((l) => l.slot === "handle");
    expect(lines.map((l) => [l.quantity, l.partKeys])).toEqual([[1, ["door-fold"]]]);
  });

  it("keeps play around the shelf and checks shelves and leaves like other cabinets", () => {
    const [bottom, shelf] = ["bottom", "shelf"].map((type) => made(config("left")).parts.find((p) => p.type === type)!);
    expect(shelf.position.x + shelf.size.x).toBeLessThan(900 - 18);
    expect(shelf.size.x).toBeLessThan(bottom.size.x);
    const codes = (patch: Partial<CabinetConfig>) => { const result = generateCabinet(config("left", patch)); return result.ok ? [] : result.errors.map((e) => e.code); };
    expect(codes({ sections: [{ ...config("left").sections[0], shelfCount: 8 }] })).toContain("shelf_spacing_too_small");
    expect(codes({ width: 1200, blindCorner: { side: "left", width: 1200 } })).toContain("door_too_wide");
  });

  it("refuses arms that leave no room for the leaves", () => {
    expect(generateCabinet(config("left", { width: 620, blindCorner: { side: "left", width: 620 } })).ok).toBe(false);
  });
});

describe("L-shaped corner in a kitchen", () => {
  it.each([["left", 0], ["right", 3900]] as const)("stands alone in an empty %s corner with a worktop over both arms", (side, s) => {
    const next = insert(kitchen([]), s);
    expect(next).not.toBeNull();
    const l = next!.layout.cabinets.find((c) => isLCorner(c.config))!;
    expect(l.config.blindCorner).toEqual({ side, width: 900 });
    expect(cabinetBox(l)).toMatchObject({ widthMm: 900 });
    expect(slabs(next!.layout).map((t) => [t.length, t.depth])).toEqual([[900, 598], [302, 598]]);
    expect(validateLayout(ctx, next!.layout)).toEqual([]);
  });

  it("moves the rows of both walls away to 90 cm", () => {
    const before = kitchen([{ kind: "door", s: 0, width: 600 }, { kind: "drawer", s: 600, width: 600 }, { kind: "door", s: frames[LEFT].lengthMm - 1200, width: 600, wall: LEFT }]);
    const next = insert(before, 0)!;
    expect(next).not.toBeNull();
    const [own, other] = rows(next.layout);
    expect(own).toEqual([["corner", 0, 900], ["door", 900, 1500], ["drawer", 1500, 2100]]);
    expect(other).toEqual([["door", frames[LEFT].lengthMm - 1500, frames[LEFT].lengthMm - 900]]);
    expect(next.layout.countertops).toHaveLength(2);
    expect(slabs(next.layout).map((t) => t.length).sort()).toEqual([2100, 902]);
  });

  it("takes the place of a blind corner, whichever wall it stands on", () => {
    const own = insert(kitchen([{ kind: "corner", s: 0, width: 1100, side: "left" }, { kind: "drawer", s: 1100, width: 600 }]), 0)!;
    expect(rows(own.layout)[0].slice(0, 2).map((u) => u[0])).toEqual(["corner", "drawer"]);
    expect(own.layout.cabinets.filter((c) => c.config.blindCorner)).toHaveLength(1);
    expect(rows(own.layout)[0][1][1]).toBe(900);
    const other = insert(kitchen([{ kind: "corner", s: 0, width: 1100, wall: RIGHT, side: "left" }, { kind: "drawer", s: 1100, width: 600, wall: RIGHT }]), 3900)!;
    expect(other.layout.cabinets.filter((c) => c.config.blindCorner).map((c) => c.config.type)).toEqual(["base_l_corner"]);
    expect(rows(other.layout).find((r) => r.some((u) => u[0] === "drawer"))![0][1]).toBe(900);
  });

  it("goes from its card to the blind corner first, then to a free corner, never twice to the same one", () => {
    const item = { componentId: "kend-l", widthMm: 900 };
    const options = { makeId, rules: DEFAULT_FILLER_RULES, prefer: null };
    const first = placeItem(ctx, kitchen([{ kind: "corner", s: 0, width: 1100, wall: RIGHT, side: "left" }]), item, options)!;
    expect(first.layout.cabinets.map((c) => c.config.type)).toEqual(["base_l_corner"]);
    const second = placeItem(ctx, first.layout, item, options)!;
    expect(second.layout.cabinets.map((c) => c.config.type)).toEqual(["base_l_corner", "base_l_corner"]);
    expect(validateLayout(ctx, second.layout)).toEqual([]);
  });

  it("replaces a blind corner in a U-shaped kitchen, where the next corner holds the far end", () => {
    const length = frames[0].lengthMm;
    const before = kitchen([
      { kind: "corner", s: 0, width: 1100, side: "left" },
      { kind: "sink", s: 1100, width: 800 },
      { kind: "sink", s: 1900, width: 800 },
      { kind: "corner", s: length - 1100, width: 1100, side: "right" },
    ]);
    const next = insert(before, 0);
    expect(next).not.toBeNull();
    expect(rows(next!.layout)[0][0]).toEqual(["corner", 0, 900]);
    expect(rows(next!.layout)[0].at(-1)![2]).toBe(length);
    expect(validateLayout(ctx, next!.layout)).toEqual([]);
  });

  it("leaves no hole in the worktop between the arm and a row that starts further on", () => {
    const length = frames[LEFT].lengthMm;
    const layout = insert(kitchen([{ kind: "door", s: length - 960 - 600, width: 600, wall: LEFT }]), 0)!.layout;
    const spans = layout.countertops.filter((t) => t.placement.rotationDeg === frames[LEFT].rotationDeg).map((t) => {
      const box = countertopBox(t);
      const from = alongOf(frames[LEFT], box.origin);
      return [Math.round(from), Math.round(from + box.widthMm)];
    }).sort((a, b) => a[0] - b[0]);
    expect(spans.at(-1)![1]).toBe(length - 598);
    for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeLessThanOrEqual(spans[i - 1][1] + 1);
  });

  it("makes the worktop again when only the arms get deeper", () => {
    const layout = insert(kitchen([]), 0)!.layout;
    const deeper = { ...layout, cabinets: layout.cabinets.map((c) => ({ ...c, config: { ...c.config, depth: 600 } })) };
    expect(baseCabinetSignature(deeper)).not.toBe(baseCabinetSignature(layout));
  });

  it("is refused when a row has no room for it, and nothing changes", () => {
    const before = kitchen([0, 1, 2, 3, 4].map((i) => ({ kind: "sink" as const, s: i * 800, width: 800 })));
    const copy = structuredClone(before);
    expect(insert(before, 0)).toBeNull();
    expect(before).toEqual(copy);
  });

  it("keeps its corner when a neighbour changes", () => {
    const layout = insert(kitchen([{ kind: "door", s: 900, width: 600 }]), 0)!.layout;
    const door = layout.cabinets.find((c) => !isLCorner(c.config))!;
    const wider = editKitchen(ctx, layout, { type: "resize", id: door.id, widthMm: 800 }, makeId)!;
    expect(rows(wider.layout)[0]).toEqual([["corner", 0, 900], ["door", 900, 1700]]);
    const l = layout.cabinets.find((c) => isLCorner(c.config))!;
    expect(editKitchen(ctx, layout, { type: "remove", id: l.id }, makeId)!.layout.cabinets.some((c) => isLCorner(c.config))).toBe(false);
  });
});

describe("L-shaped corner in the workshop", () => {
  const layout = insert(kitchen([{ kind: "door", s: 900, width: 600 }]), 0)!.layout;
  const placed = layout.cabinets.find((c) => isLCorner(c.config))!;
  const cabinet = made(placed.config);

  it("names every part in Albanian", () => {
    for (const p of cabinet.parts) expect(partName(p.name), p.name).not.toBe(p.name);
  });

  it("goes to the cut list and the assembly guide without a missing part", () => {
    const result = manufacture(layout);
    const component = buildComponents(result, new Map()).find((c) => c.id === placed.id)!;
    const panels = cabinet.parts.filter((p) => p.kind === "panel");
    expect(component.pieces).toBe(panels.length);
    expect(component.parts.filter((p) => p.note).map((p) => p.type)).toEqual(["bottom", "shelf"]);
    for (const groovedBack of [true, false]) {
      const steps = assemblySteps({ category: "base", types: new Set(cabinet.parts.map((p) => p.type)), groovedBack, lShaped: true });
      expect(steps.map((s) => s.nr)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(steps[2].types).toEqual(groovedBack ? ["back"] : ["rail_front", "rail_back"]);
      const hardware = componentHardware(result.hardware, placed.id);
      const needs = steps.map((s) => stepNeeds(s, component.parts, hardware));
      expect(needs.flatMap((n) => n.parts.map((p) => p.nr)).sort((a, b) => a - b)).toEqual(component.parts.map((p) => p.nr));
      expect(needs.flatMap((n) => n.hardware.map((h) => h.name)).sort()).toEqual(hardware.map((h) => h.name).sort());
    }
  });

  it("tells only the steps that this cabinet has", () => {
    const text = (...types: PartType[]) => JSON.stringify(assemblySteps({ category: "base", types: new Set<PartType>(["side_left", "side_right", "bottom", "back", "rail_front", "door", ...types]), groovedBack: true, lShaped: true }));
    expect(text("leg", "shelf")).not.toContain("Bazamenti");
    expect(text("leg", "shelf")).toContain("Rafti L");
    expect(text("plinth")).toContain("Bazamenti vjen");
    expect(text("plinth")).not.toMatch(/Rafti L|gjashtë këmbët/);
  });

  it("draws the cut-out where the part has it", () => {
    for (const side of ["left", "right"] as const) {
      const bottom = made(config(side)).parts.find((p) => p.type === "bottom")!;
      if (!hasNotch(bottom)) throw new Error("no notch");
      const shape = notchedBoard(bottom);
      shape.computeBoundingBox();
      const { min, max } = shape.boundingBox!;
      expect([max.x - min.x, max.y - min.y, max.z - min.z].map((m) => Math.round(m * 1000))).toEqual([bottom.size.x, bottom.size.y, bottom.size.z].map(Math.round));
      const at = shape.attributes.position;
      const front = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getZ(i)]).filter(([, z]) => z > max.z - 1e-6).map(([x]) => x);
      // The corner that is cut out lies at the front, away from the corner of the walls.
      if (side === "left") expect(Math.max(...front)).toBeLessThan(max.x - 0.2);
      else expect(Math.min(...front)).toBeGreaterThan(min.x + 0.2);
    }
  });

  it("shows its second leaf on the drawing of the other wall", () => {
    const f = frames[LEFT];
    const view = wallView(ctx, layout, kitchenRuns(ctx, layout).filter((r) => r.frame.wallId === f.wallId), f);
    expect(view.units.map(({ unit }) => [unit.id, unit.s, unit.s + unit.widthMm])).toEqual([[placed.id, f.lengthMm - 900, f.lengthMm - 578]]);
  });
});
