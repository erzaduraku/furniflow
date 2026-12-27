import { beforeEach, describe, expect, it } from "vitest";

import { cabinetConfigSchema, createDefaultConfig, generateCabinet, section, type CabinetConfig, type GeneratedCabinet } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, manufacturingInputHash, type ManufacturingInput } from "@/engines/manufacturing";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { planCeilingExtension, restoreCeilingExtension } from "@/features/furniture/layout/ceiling-extension";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { newCabinet } from "@/features/furniture/layout/ops";
import { placedCabinetToRpcRow, rowToPlacedCabinet } from "@/features/furniture/layout/persistence";
import { cabinetBox, generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import type { RoomDocument } from "@/features/rooms/types";

// ---------------------------------------------------------------- fixtures (4000 × 3000 mm kitchen)
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

function room(ceilingHeightMm = 2600): RoomDocument {
  let w = 0;
  return { id: ROOM, projectId: PROJECT, name: "Kitchen", roomType: "kitchen", ceilingHeightMm, walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`), openings: [], obstacles: [] };
}

const layout = (cabinets: PlacedCabinet[]): LayoutDocument => ({ projectId: PROJECT, roomId: ROOM, cabinets, countertops: [] });

const wall = (x: number, elevationMm = 1400, type: Parameters<typeof newCabinet>[0] = "wall_double_door") =>
  newCabinet(type, uuid(), `Wall ${seq}`, { xMm: x, yMm: 0, rotationDeg: 0, elevationMm });

const generated = (config: CabinetConfig): GeneratedCabinet => {
  const r = generateCabinet(config);
  if (!r.ok) throw new Error(r.errors[0].message);
  return r.cabinet;
};
const part = (c: GeneratedCabinet, type: string) => c.parts.filter((p) => p.type === type);

const editor = () => useLayoutEditor.getState();
function loadEditor(doc: RoomDocument, cabinets: PlacedCabinet[]) {
  editor().load(doc, { cabinets: cabinets.map((cabinet) => ({ cabinet, updatedAt: "2026-12-16T10:00:00Z" })), countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
}

beforeEach(() => {
  seq = 0;
});

// ---------------------------------------------------------------- calculation
describe("ceiling extension: height calculation", () => {
  it("uses ceiling − bottom elevation − clearance exactly", () => {
    const c = wall(0, 1400);
    const plan = planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 0);
    expect(plan.ok).toBe(true);
    const t = plan.targets[0];
    expect(t).toMatchObject({ ceilingHeightMm: 2600, bottomMm: 1400, currentHeightMm: 720, newHeightMm: 1200, additionalMm: 480 });
    const extended = plan.layout!.cabinets[0];
    expect(cabinetBox(extended).topMm).toBe(2600);
  });

  it("subtracts the top clearance", () => {
    const c = wall(0, 1400);
    const t = planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 20).targets[0];
    expect(t.newHeightMm).toBe(1180);
    expect(t.warnings.some((w) => w.includes("Pa hapësirë sipër"))).toBe(false);
  });

  it("calculates each selected cabinet from its own elevation", () => {
    const a = wall(0, 1400);
    const b = wall(900, 1550, "wall_single_door");
    const plan = planCeilingExtension(roomContext(room(2600)), layout([a, b]), [a.id, b.id], 10);
    expect(plan.ok).toBe(true);
    expect(plan.targets.map((t) => t.newHeightMm)).toEqual([1190, 1040]);
    for (const c of plan.layout!.cabinets) expect(cabinetBox(c).topMm).toBe(2590);
  });

  it("adds no cabinets and keeps width, depth, position, type, profile and materials", () => {
    const c = wall(0, 1400);
    c.config = { ...c.config, materials: { ...c.config.materials, front: "preview:oak" } };
    const plan = planCeilingExtension(roomContext(room()), layout([c]), [c.id], 0);
    const next = plan.layout!.cabinets;
    expect(next).toHaveLength(1);
    const { height, sections, ceilingExtension, ...rest } = next[0].config;
    const { height: h0, sections: s0, ceilingExtension: e0, ...rest0 } = c.config;
    expect(rest).toEqual(rest0);
    expect(next[0].placement).toEqual(c.placement);
    expect([height, h0, sections, s0, e0]).toEqual([1200, 720, s0, s0, undefined]);
    expect(ceilingExtension).toEqual({ originalHeight: 720, originalSections: s0, clearance: 0 });
  });
});

// ---------------------------------------------------------------- validation
describe("ceiling extension: validation", () => {
  it("rejects a missing ceiling height and a negative clearance", () => {
    const c = wall(0);
    expect(planCeilingExtension(roomContext({ ...room(), ceilingHeightMm: 0 }), layout([c]), [c.id], 0).errors[0]).toMatch(/nuk ka lartësi tavani/);
    expect(planCeilingExtension(roomContext(room()), layout([c]), [c.id], -5).errors[0]).toMatch(/Hapësira sipër/);
    expect(planCeilingExtension(roomContext(room()), layout([c]), [], 0).errors[0]).toMatch(/Zgjidh së paku një/);
  });

  it("rejects invalid positions and negative available height", () => {
    const high = wall(0, 2700);
    expect(planCeilingExtension(roomContext(room(2600)), layout([high]), [high.id], 0).targets[0].errors[0]).toMatch(/te tavani ose mbi të/);
    const c = wall(0, 2500);
    expect(planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 200).targets[0].errors[0]).toMatch(/Nuk mbetet lartësi/);
  });

  it("rejects cabinets already at or above the ceiling line instead of shrinking them", () => {
    const c = wall(0, 1880); // 1880 + 720 = 2600
    expect(planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 0).targets[0].errors[0]).toMatch(/E arrin tashmë/);
    expect(planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 50).targets[0].errors[0]).toMatch(/do ta ulte/);
  });

  it("only extends wall cabinets", () => {
    const tall = newCabinet("tall_storage", uuid(), "Tall", { xMm: 0, yMm: 0, rotationDeg: 0 });
    expect(planCeilingExtension(roomContext(room()), layout([tall]), [tall.id], 0).targets[0].errors[0]).toMatch(/Vetëm kutitë lart/);
  });

  it("reports heights over the wall-cabinet limit instead of clamping", () => {
    const c = wall(0, 1400);
    const plan = planCeilingExtension(roomContext(room(2800)), layout([c]), [c.id], 0);
    expect(plan.ok).toBe(false);
    expect(plan.layout).toBeNull();
    expect(plan.targets[0].errors[0]).toMatch(/më së shumti 1200 mm/);
  });

  it("rejects an extension that would run into a cabinet mounted above", () => {
    const lower = wall(0, 1400);
    const upper = wall(0, 2200);
    upper.config = { ...upper.config, height: 400 };
    const doc = layout([lower, upper]);
    expect(validateLayout(roomContext(room()), doc)).toEqual([]);
    const plan = planCeilingExtension(roomContext(room()), doc, [lower.id], 0);
    expect(plan.ok).toBe(false);
    expect(plan.targets[0].errors[0]).toMatch(/mbivendoset/);
  });

  it("refuses to extend a cabinet whose current configuration is invalid", () => {
    const c = wall(0, 1400);
    c.config = { ...c.config, sections: [section({ front: "doors", doorCount: 2, shelfCount: 10 })] };
    expect(generateCached(c.config).ok).toBe(false);
    const plan = planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 0);
    expect(plan.targets[0].errors[0]).toMatch(/Konfigurimi aktual nuk është i vlefshëm/);
  });

  it("regenerates lift-up flaps at the new height", () => {
    const c = wall(0, 2000, "wall_lift_up");
    const plan = planCeilingExtension(roomContext(room(2600)), layout([c]), [c.id], 0);
    expect(plan.ok).toBe(true);
    const delta = plan.targets[0].additionalMm;
    const flaps = (config: CabinetConfig) => part(generated(config), "flap").reduce((s, p) => s + p.size.y, 0);
    expect(flaps(plan.layout!.cabinets[0].config)).toBeCloseTo(flaps(c.config) + delta, 6);
  });
});

// ---------------------------------------------------------------- regeneration
describe("ceiling extension: parametric regeneration", () => {
  it("regenerates sides, back, doors and hinges from the new height", () => {
    const c = wall(0, 1400);
    const before = generated(c.config);
    const plan = planCeilingExtension(roomContext(room()), layout([c]), [c.id], 0);
    const after = generated(plan.layout!.cabinets[0].config);
    const delta = 480;

    expect(after.parts.map((p) => p.key).sort()).toEqual(before.parts.map((p) => p.key).sort());
    for (const type of ["side_left", "side_right", "back"]) {
      expect(part(after, type)[0].size.y).toBeCloseTo(part(before, type)[0].size.y + delta, 6);
    }
    for (const type of ["top", "bottom"]) expect(part(after, type)[0].size).toEqual(part(before, type)[0].size);
    expect(part(after, "top")[0].position.y).toBeCloseTo(part(before, "top")[0].position.y + delta, 6);
    const doorsBefore = part(before, "door");
    const doorsAfter = part(after, "door");
    expect(doorsAfter).toHaveLength(doorsBefore.length);
    doorsAfter.forEach((d, i) => {
      expect(d.size.y).toBeCloseTo(doorsBefore[i].size.y + delta, 6);
      expect(d.size.x).toBe(doorsBefore[i].size.x);
    });
    expect(part(after, "shelf")).toHaveLength(part(before, "shelf").length);
    expect(part(after, "shelf")[0].size).toEqual(part(before, "shelf")[0].size);

    const t = plan.targets[0];
    expect(t.doorChange).toMatchObject({ count: 2, hingesFrom: 2, hingesTo: 3 });
    expect(t.warnings.some((w) => w.includes("3 mentesha për derë"))).toBe(true);
    expect(part(after, "door")[0].notes.some((n) => n.startsWith("3 hinges"))).toBe(true);
  });

  it("grows the top section when every section has a fixed height", () => {
    const c = wall(0, 1400);
    c.config = { ...c.config, sections: [section({ front: "doors", doorCount: 2, height: 300 }), section({ front: "doors", doorCount: 2, height: 366 })] };
    expect(generateCached(c.config).ok).toBe(true);
    const plan = planCeilingExtension(roomContext(room()), layout([c]), [c.id], 0);
    expect(plan.ok).toBe(true);
    expect(plan.targets[0].sectionChanges).toEqual([{ index: 1, fromMm: 366, toMm: 846 }]);
    expect(plan.layout!.cabinets[0].config.sections.map((s) => s.height)).toEqual([300, 846]);
  });
});

// ---------------------------------------------------------------- manufacturing
describe("ceiling extension: manufacturing outputs", () => {
  const input = (config: CabinetConfig): ManufacturingInput => ({
    project: { id: PROJECT, name: "Kitchen", code: "P26-0001", version: 1 },
    cabinets: [{ instanceId: config.id, name: "Wall", config, engineVersion: 1 }],
    countertops: [],
    catalog: { materials: [], hardware: [] },
    settings: DEFAULT_MANUFACTURING_SETTINGS,
  });

  it("changes the input hash and regenerates cutting list, BOM, banding and hardware", () => {
    const c = wall(0, 1400);
    const extended = planCeilingExtension(roomContext(room()), layout([c]), [c.id], 0).layout!.cabinets[0].config;
    const before = generateManufacturing(input(c.config));
    const after = generateManufacturing(input(extended));

    expect(manufacturingInputHash(input(extended))).not.toBe(manufacturingInputHash(input(c.config)));
    const side = (r: typeof before) => r.cuttingList.find((row) => row.partType === "side_left")!;
    expect(side(after).length).toBeCloseTo(side(before).length + 480, 6);
    const doorRow = (r: typeof before) => r.cuttingList.find((row) => row.partType === "door")!;
    expect(doorRow(after).length).toBeCloseTo(doorRow(before).length + 480, 6);
    expect(after.summary.netBoardAreaM2).toBeGreaterThan(before.summary.netBoardAreaM2);
    expect(after.summary.edgeBandingM).toBeGreaterThan(before.summary.edgeBandingM);
    const hinges = (r: typeof before) => r.hardware.filter((h) => h.category === "hinge").reduce((s, h) => s + h.quantity, 0);
    expect([hinges(before), hinges(after)]).toEqual([4, 6]);
  });
});

// ---------------------------------------------------------------- persistence, undo and restore
describe("ceiling extension: persistence, undo and restore", () => {
  it("keeps the original configuration through a save/load round trip and restores it", () => {
    const c = wall(0, 1400);
    const extended = planCeilingExtension(roomContext(room()), layout([c]), [c.id], 15).layout!.cabinets[0];
    const row = placedCabinetToRpcRow(extended, generated(extended.config), 0, null);
    expect(row.height_mm).toBe(1185);
    const loaded = rowToPlacedCabinet({ ...row, project_id: PROJECT, room_id: ROOM, updated_at: "2026-12-16T10:00:00Z" } as Parameters<typeof rowToPlacedCabinet>[0])!;
    expect(loaded.config.ceilingExtension).toEqual({ originalHeight: 720, originalSections: c.config.sections, clearance: 15 });

    const { layout: restored, errors } = restoreCeilingExtension(layout([loaded]), [loaded.id]);
    expect(errors).toEqual([]);
    expect(restored.cabinets[0].config.height).toBe(720);
    expect(restored.cabinets[0].config.sections).toEqual(c.config.sections);
    expect(restored.cabinets[0].config.ceilingExtension).toBeNull();
    expect(generated(restored.cabinets[0].config).parts.map((p) => [p.key, p.size])).toEqual(generated(c.config).parts.map((p) => [p.key, p.size]));
  });

  it("re-extending keeps the very first original height", () => {
    const c = wall(0, 1400);
    const first = planCeilingExtension(roomContext(room()), layout([c]), [c.id], 100).layout!;
    const second = planCeilingExtension(roomContext(room()), first, [c.id], 0).layout!;
    expect(second.cabinets[0].config.height).toBe(1200);
    expect(second.cabinets[0].config.ceilingExtension?.originalHeight).toBe(720);
  });

  it("applies through the editor history: preview does not edit, undo and redo work", () => {
    const c = wall(0, 1400);
    loadEditor(room(), [c]);
    const ctx = editor().room!;
    const plan = planCeilingExtension(ctx, editor().doc!, [c.id], 0);

    editor().setPreview(plan.layout);
    expect(editor().doc!.cabinets[0].config.height).toBe(720);
    expect(editor().revision).toBe(0);

    expect(editor().apply(() => plan.layout!)).toBe(true);
    expect(editor().preview).toBeNull();
    expect(editor().doc!.cabinets[0].config.height).toBe(1200);
    editor().undo();
    expect(editor().doc!.cabinets[0].config.height).toBe(720);
    editor().redo();
    expect(editor().doc!.cabinets[0].config.height).toBe(1200);

    expect(editor().apply((d) => restoreCeilingExtension(d, [c.id]).layout)).toBe(true);
    expect(editor().doc!.cabinets[0].config).toMatchObject({ height: 720, ceilingExtension: null });
  });

  it("accepts stored configurations without the extension field", () => {
    const config = createDefaultConfig("wall_single_door", uuid());
    expect(cabinetConfigSchema.safeParse(config).success).toBe(true);
    expect(cabinetConfigSchema.safeParse({ ...config, ceilingExtension: { originalHeight: 0, originalSections: [], clearance: 0 } }).success).toBe(false);
  });
});
