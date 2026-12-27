import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);
const roomQueries = vi.hoisted(() => ({ getRoomDocument: vi.fn() }));
vi.mock("@/features/rooms/queries/room-queries", () => roomQueries);
vi.mock("@/features/furniture/materials/load-catalog", async () => {
  const { PREVIEW_CATALOG } = await import("@/features/furniture/materials/catalog");
  return { loadMaterialCatalog: async () => PREVIEW_CATALOG };
});

import { partToBox } from "@/engines/cabinet/geometry";
import { saveFurnitureLayout } from "@/features/furniture/actions/layout-actions";
import { buildSavePayload, useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { boxesOverlap, roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { cabinetRuns, generateCountertops } from "@/features/furniture/layout/countertops";
import { duplicateCabinet, findFreePlacement, newCabinet, setMaterial } from "@/features/furniture/layout/ops";
import { placedCabinetToRpcRow, rowToPlacedCabinet, rowsToLayout, type PlacedFurnitureRow } from "@/features/furniture/layout/persistence";
import { boxCorners, cabinetBox, cabinetExtents, generateCached, localToPlan, rotateCabinet } from "@/features/furniture/layout/placement";
import { cabinetWorldPoint, placementToWorld } from "@/features/furniture/layout/scene";
import { DEFAULT_SNAP, measureClearances, snapCabinet } from "@/features/furniture/layout/snapping";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG, searchMaterials, unknownMaterialIds } from "@/features/furniture/materials/catalog";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import { mmToWorld } from "@/features/rooms/three/units";
import type { Opening, RoomDocument } from "@/features/rooms/types";

// ---------------------------------------------------------------- fixtures
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

/** 4000 × 3000 mm rectangle, walls clockwise from the origin; wall 0 runs along y = 0 (top of the plan). */
function room(extra: Partial<RoomDocument> = {}): RoomDocument {
  let w = 0;
  return {
    id: ROOM,
    projectId: PROJECT,
    name: "Kitchen",
    roomType: "kitchen",
    ceilingHeightMm: 2600,
    walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`),
    openings: [],
    obstacles: [],
    ...extra,
  };
}

const layout = (cabinets: PlacedCabinet[] = []): LayoutDocument => ({ projectId: PROJECT, roomId: ROOM, cabinets, countertops: [] });

const base = (x: number, y = 0, rotationDeg = 0, type: Parameters<typeof newCabinet>[0] = "base_drawer") =>
  newCabinet(type, uuid(), `Cabinet ${seq}`, { xMm: x, yMm: y, rotationDeg });

const opening = (o: Partial<Opening>): Opening => ({
  id: uuid(),
  wallId: "wall-1",
  type: "door",
  offsetMm: 2000,
  widthMm: 900,
  heightMm: 2100,
  sillHeightMm: 0,
  swing: "left",
  opensInward: true,
  ...o,
});

const editor = () => useLayoutEditor.getState();
function loadEditor(doc: RoomDocument = room(), cabinets: PlacedCabinet[] = []) {
  editor().load(doc, { cabinets: cabinets.map((cabinet) => ({ cabinet, updatedAt: "2026-12-16T10:00:00Z" })), countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
}

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue({ id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] });
});

// ---------------------------------------------------------------- creation and placement
describe("furniture creation and placement", () => {
  it("creates cabinets from the engine defaults with category mounting heights", () => {
    const b = newCabinet("base_single_door", uuid(), "B");
    const w = newCabinet("wall_double_door", uuid(), "W");
    expect(b.config.id).toBe(b.id);
    expect(b.placement.elevationMm).toBe(0);
    expect(w.placement.elevationMm).toBe(1400);
    expect(generateCached(b.config).ok).toBe(true);
  });

  it("maps cabinet space onto the plan by one rotation plus translation", () => {
    const c = base(1000, 500, 90);
    // Width runs along +y, the front faces −x after a 90° clockwise turn.
    expect(localToPlan(c.placement, 100, 0)).toEqual({ x: 1000, y: 600 });
    const p = localToPlan(c.placement, 0, 200);
    expect(p.x).toBeCloseTo(800);
    expect(p.y).toBeCloseTo(500);
    const t = placementToWorld(c.placement);
    expect(t.position).toEqual([1, 0, 0.5]);
    expect(t.rotationY).toBeCloseTo(-Math.PI / 2);
  });

  it("rotates about the footprint centre", () => {
    const c = base(1000, 1000);
    const before = boxCorners(cabinetBox(c));
    const after = boxCorners(cabinetBox({ ...c, placement: rotateCabinet(c, 180) }));
    const centre = (pts: { x: number; y: number }[]) => ({ x: pts.reduce((s, p) => s + p.x, 0) / 4, y: pts.reduce((s, p) => s + p.y, 0) / 4 });
    expect(centre(after).x).toBeCloseTo(centre(before).x, 0);
    expect(centre(after).y).toBeCloseTo(centre(before).y, 0);
  });

  it("finds the first free spot along the walls", () => {
    const ctx = roomContext(room());
    const first = base(0);
    const doc = layout([{ ...first, placement: findFreePlacement(ctx, layout(), first, DEFAULT_SNAP)! }]);
    const second = base(0);
    const placement = findFreePlacement(ctx, doc, second, DEFAULT_SNAP)!;
    const next = layout([...doc.cabinets, { ...second, placement }]);
    expect(validateLayout(ctx, next)).toEqual([]);
    expect(placement.xMm).toBe(cabinetExtents(first.config).width);
  });
});

// ---------------------------------------------------------------- geometry matches configuration
describe("placed geometry", () => {
  it("renders engine parts unchanged: world part sizes equal the configured part dimensions", () => {
    const c = base(1200, 0, 0, "base_double_door");
    const result = generateCached(c.config);
    if (!result.ok) throw new Error("invalid");
    for (const part of result.cabinet.parts) {
      const box = partToBox(part);
      expect(box.size).toEqual([mmToWorld(part.size.x), mmToWorld(part.size.y), mmToWorld(part.size.z)]);
    }
    const ext = cabinetExtents(c.config);
    expect(cabinetBox(c)).toMatchObject({ widthMm: ext.width, depthMm: ext.depth, bottomMm: 0, topMm: ext.height });
    expect(ext.width).toBe(c.config.width);
    expect(cabinetWorldPoint(c, ext.width, ext.height, 0)).toEqual([mmToWorld(1200 + ext.width), mmToWorld(ext.height), 0]);
  });
});

// ---------------------------------------------------------------- snapping and alignment
describe("wall snapping and alignment", () => {
  const ctx = roomContext(room());

  it("snaps the back to the nearest wall and turns the front into the room", () => {
    const c = base(0, 0, 45);
    const top = snapCabinet(ctx, layout(), c, { x: 2000, y: 400 }, DEFAULT_SNAP);
    expect(top.placement).toMatchObject({ yMm: 0, rotationDeg: 0 });
    expect(top.wallId).toBe("wall-1");
    const right = snapCabinet(ctx, layout(), c, { x: 3650, y: 1500 }, DEFAULT_SNAP);
    expect(right.placement).toMatchObject({ xMm: 4000, rotationDeg: 90 });
    expect(validateLayout(ctx, layout([{ ...c, placement: right.placement }]))).toEqual([]);
  });

  it("snaps into corners", () => {
    const c = base(0);
    const w = cabinetExtents(c.config).width;
    expect(snapCabinet(ctx, layout(), c, { x: w / 2 + 80, y: 300 }, DEFAULT_SNAP).placement.xMm).toBe(0);
    const right = snapCabinet(ctx, layout(), c, { x: 4000 - w / 2 - 60, y: 300 }, DEFAULT_SNAP);
    expect(right.placement.xMm).toBe(4000 - w);
    expect(right.guides.some((g) => g.kind === "corner")).toBe(true);
  });

  it("aligns adjacent cabinets flush, with the configured spacing", () => {
    const a = base(1000);
    const b = base(0);
    const w = cabinetExtents(a.config).width;
    const doc = layout([a]);
    const flush = snapCabinet(ctx, doc, b, { x: 1000 + w + w / 2 + 70, y: 300 }, DEFAULT_SNAP);
    expect(flush.placement.xMm).toBe(1000 + w);
    expect(flush.guides.some((g) => g.kind === "edge")).toBe(true);
    const spaced = snapCabinet(ctx, doc, b, { x: 1000 + w + w / 2 + 70, y: 300 }, { ...DEFAULT_SNAP, spacingMm: 3 });
    expect(spaced.placement.xMm).toBe(1000 + w + 3);
    expect(validateLayout(ctx, layout([a, { ...b, placement: flush.placement }]))).toEqual([]);
  });

  it("aligns wall cabinet tops and stacks wall cabinets over base cabinets edge to edge", () => {
    const w1 = newCabinet("wall_double_door", uuid(), "W1", { xMm: 1000, elevationMm: 1500 });
    const w2 = newCabinet("wall_lift_up", uuid(), "W2");
    const top1 = cabinetBox(w1).topMm;
    const r = snapCabinet(ctx, layout([w1]), w2, { x: 1000 + 800 + 400 + 50, y: 200 }, DEFAULT_SNAP);
    expect(r.placement.xMm).toBe(1800);
    expect(r.placement.elevationMm + cabinetExtents(w2.config).height).toBe(top1);

    const b = base(1000, 0, 0, "base_double_door");
    const w = newCabinet("wall_double_door", uuid(), "W");
    const stacked = snapCabinet(ctx, layout([b]), w, { x: 1000 + 400 + 60, y: 200 }, DEFAULT_SNAP);
    expect(stacked.placement.xMm).toBe(1000);
  });

  it("keeps free manual positions when snapping is off", () => {
    const c = base(0, 0, 30);
    const r = snapCabinet(ctx, layout(), c, { x: 2000, y: 400 }, { ...DEFAULT_SNAP, enabled: false });
    expect(r.placement.rotationDeg).toBe(30);
    expect(r.guides).toEqual([]);
    expect(boxCorners(cabinetBox({ ...c, placement: r.placement })).reduce((s, p) => s + p.x, 0) / 4).toBeCloseTo(2000, 0);
  });

  it("measures distances to walls and neighbours", () => {
    const a = base(0);
    const b = base(1000);
    const w = cabinetExtents(a.config).width;
    const cl = measureClearances(ctx, layout([a, b]), a.id);
    expect(cl.find((c) => c.side === "left")!.mm).toBe(0);
    expect(cl.find((c) => c.side === "right")!.mm).toBe(1000 - w);
    expect(cl.find((c) => c.side === "front")!.mm).toBe(3000 - cabinetExtents(a.config).depth);
  });
});

// ---------------------------------------------------------------- collisions
describe("collision detection", () => {
  it("reports overlapping cabinets but not touching ones", () => {
    const ctx = roomContext(room());
    const a = base(1000);
    const w = cabinetExtents(a.config).width;
    expect(validateLayout(ctx, layout([a, base(1000 + w)]))).toEqual([]);
    const issues = validateLayout(ctx, layout([a, base(1000 + w - 50)]));
    expect(issues.map((i) => i.kind)).toEqual(["overlap"]);
    expect(boxesOverlap(cabinetBox(a), cabinetBox(base(1000 + w + 1)))).toBe(false);
  });

  it("detects cabinets through walls and outside the room", () => {
    const ctx = roomContext(room());
    expect(validateLayout(ctx, layout([base(1000, -100)]))[0].kind).toBe("wall");
    expect(validateLayout(ctx, layout([base(5000, 500)]))[0].kind).toBe("outside");
    const tooHigh = newCabinet("tall_storage", uuid(), "T", { xMm: 0, elevationMm: 800 });
    expect(validateLayout(ctx, layout([tooHigh])).map((i) => i.key)).toContain(`ceiling:${tooHigh.id}`);
  });

  it("keeps doors and windows clear", () => {
    const ctx = roomContext(room({ openings: [opening({}), opening({ type: "window", offsetMm: 400, widthMm: 1000, sillHeightMm: 900, heightMm: 1200, swing: null, opensInward: false })] }));
    expect(validateLayout(ctx, layout([base(2200)]))[0].kind).toBe("opening");
    // A base cabinet fits under the window sill, a tall cabinet does not.
    expect(validateLayout(ctx, layout([base(500)]))).toEqual([]);
    expect(validateLayout(ctx, layout([newCabinet("tall_storage", uuid(), "T", { xMm: 400 })]))[0].kind).toBe("opening");
  });

  it("respects blocking obstacles and the explicit overlap exception", () => {
    const ctx = roomContext(room({ obstacles: [{ id: "col", type: "column", label: "Column", wallId: null, xMm: 1300, yMm: 300, zMm: 0, widthMm: 300, depthMm: 300, heightMm: 2600, rotationDeg: 0 }] }));
    expect(validateLayout(ctx, layout([base(1000)]))[0].kind).toBe("obstacle");
    const a = base(2000);
    const b = { ...base(2100), allowOverlap: true };
    expect(validateLayout(ctx, layout([a, b]))).toEqual([]);
  });
});

// ---------------------------------------------------------------- editor store: edits, regeneration, undo/redo
describe("layout editor store", () => {
  it("adds cabinets and undoes / redoes the addition", () => {
    loadEditor();
    expect(editor().addAuto({ type: "base_drawer" })).toBe(true);
    expect(editor().doc!.cabinets).toHaveLength(1);
    expect(editor().selection?.kind).toBe("cabinet");
    editor().undo();
    expect(editor().doc!.cabinets).toHaveLength(0);
    editor().redo();
    expect(editor().doc!.cabinets).toHaveLength(1);
  });

  it("moves by dragging with snapping and rolls back invalid drops", () => {
    const a = base(0);
    const b = base(2000);
    loadEditor(room(), [a, b]);
    const s = editor();
    s.beginDrag(b.id, { x: 2300, y: 300 });
    editor().dragTo({ x: 1500, y: 350 });
    editor().endDrag();
    expect(editor().doc!.cabinets[1].placement.yMm).toBe(0);
    expect(editor().past).toHaveLength(1);

    const before = editor().doc!.cabinets[1].placement;
    editor().updateSettings({ snap: { enabled: false } });
    editor().beginDrag(b.id, { x: 0, y: 0 });
    editor().dragTo({ x: -1000, y: 0 }); // onto cabinet a
    expect(editor().liveIssues.length).toBeGreaterThan(0);
    editor().endDrag();
    expect(editor().doc!.cabinets[1].placement).toEqual(before);
    expect(editor().notice).toMatch(/mbivendoset/);
    editor().updateSettings({ snap: { enabled: true } });
  });

  it("rotates, duplicates and deletes with undo", () => {
    const a = base(1000, 1000);
    loadEditor(room(), [a]);
    editor().select({ kind: "cabinet", id: a.id });
    editor().rotateSelected(90);
    expect(editor().doc!.cabinets[0].placement.rotationDeg).toBe(90);
    editor().duplicateSelected();
    expect(editor().doc!.cabinets).toHaveLength(2);
    const copy = editor().doc!.cabinets[1];
    expect(copy.config.id).toBe(copy.id);
    editor().deleteSelected();
    expect(editor().doc!.cabinets).toHaveLength(1);
    editor().undo();
    editor().undo();
    editor().undo();
    expect(editor().doc!.cabinets[0].placement.rotationDeg).toBe(0);
  });

  it("regenerates the cabinet when dimensions or configuration change, and rejects invalid configurations", () => {
    const a = base(1000);
    loadEditor(room(), [a]);
    editor().editConfig(a.id, (d) => void (d.width = 800));
    const c = editor().doc!.cabinets[0];
    const result = generateCached(c.config);
    if (!result.ok) throw new Error("invalid");
    expect(result.cabinet.dimensions.external.width).toBe(800);
    expect(result.cabinet.parts.find((p) => p.type === "bottom")!.length).toBeLessThan(800);

    editor().editConfig(a.id, (d) => void (d.sections[0].drawerCount = 4));
    expect(generateCached(editor().doc!.cabinets[0].config).ok && editor().doc!.cabinets[0].config.sections[0].drawerCount).toBe(4);

    editor().editConfig(a.id, (d) => void (d.width = 50));
    expect(editor().doc!.cabinets[0].config.width).toBe(800);
    expect(editor().notice).toBeTruthy();

    editor().undo();
    editor().undo();
    expect(editor().doc!.cabinets[0].config.width).toBe(c.config.width === 800 ? a.config.width : a.config.width);
  });

  it("rejects resizing into a neighbour", () => {
    const a = base(1000);
    const w = cabinetExtents(a.config).width;
    const b = base(1000 + w);
    loadEditor(room(), [a, b]);
    editor().editConfig(a.id, (d) => void (d.width = w + 100));
    expect(editor().doc!.cabinets[0].config.width).toBe(a.config.width);
    expect(editor().notice).toMatch(/mbivendoset/);
  });

  it("assigns materials without changing geometry, with undo", () => {
    const a = base(1000);
    loadEditor(room(), [a]);
    editor().setCabinetMaterial(a.id, "front", "preview:oak");
    const c = editor().doc!.cabinets[0];
    const before = generateCached(a.config);
    const after = generateCached(c.config);
    if (!before.ok || !after.ok) throw new Error("invalid");
    expect(after.cabinet.parts.filter((p) => p.group === "fronts").every((p) => p.materialId === "preview:oak")).toBe(true);
    expect(after.cabinet.parts.map((p) => [p.key, p.size, p.position])).toEqual(before.cabinet.parts.map((p) => [p.key, p.size, p.position]));
    editor().undo();
    expect(editor().doc!.cabinets[0].config.materials.front).toBeNull();
    expect(setMaterial(layout([a]), a.id, "body", null).cabinets[0]).toBe(a);
  });

  it("tracks dirty state", () => {
    const a = base(1000);
    loadEditor(room(), [a]);
    expect(editor().revision).toBe(editor().savedRevision);
    editor().select({ kind: "cabinet", id: a.id });
    editor().nudgeSelected(10, 0);
    expect(editor().revision).not.toBe(editor().savedRevision);
  });
});

// ---------------------------------------------------------------- materials and countertops
describe("materials and countertops", () => {
  it("searches and filters the catalog and checks references", () => {
    expect(searchMaterials(PREVIEW_CATALOG, "lisi", null).map((m) => m.id)).toEqual(["preview:oak"]);
    expect(searchMaterials(PREVIEW_CATALOG, "", "mdf")).toHaveLength(4);
    expect(unknownMaterialIds(PREVIEW_CATALOG, ["preview:oak", null, "fake"])).toEqual(["fake"]);
  });

  it("generates one countertop per run of touching base cabinets", () => {
    const a = base(0);
    const w = cabinetExtents(a.config).width;
    const b = base(w);
    const far = base(3000);
    const wallUnit = newCabinet("wall_single_door", uuid(), "W", { xMm: 1500 });
    const doc = layout([a, b, far, wallUnit]);
    expect(cabinetRuns(doc).map((r) => r.length).sort()).toEqual([1, 2]);
    const tops = generateCountertops(doc, uuid);
    const long = tops.find((t) => t.cabinetIds.length === 2)!;
    expect(long).toMatchObject({ lengthMm: 2 * w, depthMm: cabinetExtents(a.config).depth, thicknessMm: 38, placement: { xMm: 0, yMm: 0, elevationMm: cabinetBox(a).topMm } });
    expect(validateLayout(roomContext(room()), { ...doc, countertops: tops })).toEqual([]);
    // Regenerating keeps the settings of the countertop over the same cabinets.
    const again = generateCountertops({ ...doc, countertops: [{ ...long, thicknessMm: 20 }] }, uuid);
    expect(again.find((t) => t.id === long.id)!.thicknessMm).toBe(20);
  });
});

// ---------------------------------------------------------------- persistence
describe("furniture persistence", () => {
  it("round-trips a placed cabinet through the stored row", () => {
    const c = { ...base(1234, 0, 90), allowOverlap: true };
    const result = generateCached(c.config);
    if (!result.ok) throw new Error("invalid");
    const rpc = placedCabinetToRpcRow(c, result.cabinet, 3, null);
    expect(rpc).toMatchObject({ position_x_mm: 1234, rotation_deg: 90, sort_order: 3, cabinet_type: "base_drawer", allow_overlap: true });
    expect(rpc.components).toHaveLength(result.cabinet.parts.length);
    const row: PlacedFurnitureRow = { ...rpc, project_id: PROJECT, room_id: ROOM, updated_at: "t", rotation_deg: 90 };
    expect(rowToPlacedCabinet(row)).toEqual(c);
  });

  it("restores a room's layout and lists unplaced project cabinets", () => {
    const placed = base(100);
    const loose = base(0);
    const unplaced = { position_x_mm: null, position_y_mm: null, elevation_mm: 0, rotation_deg: 0, allow_overlap: false };
    const rows: PlacedFurnitureRow[] = [
      { ...unplaced, id: placed.id, project_id: PROJECT, room_id: ROOM, name: placed.name, config: placed.config, updated_at: "t1", position_x_mm: 100, position_y_mm: 0 },
      { ...unplaced, id: loose.id, project_id: PROJECT, room_id: null, name: loose.name, config: loose.config, updated_at: "t2" },
      { ...unplaced, id: uuid(), project_id: PROJECT, room_id: "other-room", name: "x", config: loose.config, updated_at: "t3", position_x_mm: 0, position_y_mm: 0 },
      { ...unplaced, id: uuid(), project_id: PROJECT, room_id: ROOM, name: "broken", config: { nope: true }, updated_at: "t4", position_x_mm: 0, position_y_mm: 0 },
    ];
    const stored = rowsToLayout(ROOM, rows, []);
    expect(stored.cabinets.map((c) => c.cabinet)).toEqual([placed]);
    expect(stored.unplaced.map((u) => u.id)).toEqual([loose.id]);
    expect(stored.unreadable).toBe(1);

    editor().load(room(), stored, true, PROJECT, PREVIEW_CATALOG);
    expect(editor().doc!.cabinets).toEqual([placed]);
    editor().addAuto({ unplacedId: loose.id });
    const payload = buildSavePayload(editor())!;
    expect(payload.cabinets.find((c) => c.id === loose.id)).toMatchObject({ expectedUpdatedAt: "t2", changed: true });
    expect(payload.cabinets.find((c) => c.id === placed.id)).toMatchObject({ expectedUpdatedAt: "t1", changed: false });
  });

  it("sends only changed rows, deletes removed ones and updates the baseline after saving", () => {
    const a = base(0);
    const b = base(1000);
    loadEditor(room(), [a, b]);
    editor().select({ kind: "cabinet", id: b.id });
    editor().deleteSelected();
    editor().addAuto({ type: "base_single_door" });
    const p1 = buildSavePayload(editor())!;
    const added = p1.cabinets.find((c) => c.id !== a.id)!;
    expect(p1.cabinets.find((c) => c.id === a.id)!.changed).toBe(false);
    expect(added).toMatchObject({ changed: true, expectedUpdatedAt: null });
    expect(p1.deletedCabinetIds).toEqual([b.id]);

    const s = editor();
    s.markSaved(s.revision, s.doc!, { cabinets: { [added.id]: "t9" }, countertops: {} }, { cabinets: [b.id], countertops: [] });
    const p2 = buildSavePayload(editor())!;
    expect(p2.cabinets.every((c) => !c.changed)).toBe(true);
    expect(p2.deletedCabinetIds).toEqual([]);
    expect(p2.cabinets.find((c) => c.id === added.id)!.expectedUpdatedAt).toBe("t9");
    expect(editor().revision).toBe(editor().savedRevision);
  });
});

// ---------------------------------------------------------------- server action
describe("saveFurnitureLayout", () => {
  function input(cabinets: PlacedCabinet[], changed = true) {
    return {
      projectId: PROJECT,
      roomId: ROOM,
      cabinets: cabinets.map((c) => ({ id: c.id, name: c.name, config: c.config, placement: c.placement, allowOverlap: c.allowOverlap, expectedUpdatedAt: null, changed })),
      countertops: [],
      deletedCabinetIds: [],
      deletedCountertopIds: [],
    };
  }
  function mockRpc(result: { data?: unknown; error?: unknown }) {
    const rpc = vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null }));
    supabaseServer.createClient.mockResolvedValue({ rpc });
    roomQueries.getRoomDocument.mockResolvedValue({ doc: room({ openings: [opening({})] }), updatedAt: "r" });
    return rpc;
  }

  it("regenerates, validates and writes changed cabinets in one RPC", async () => {
    const a = base(0);
    const rpc = mockRpc({ data: { cabinets: { [a.id]: "t1" }, countertops: {} } });
    await expect(saveFurnitureLayout(input([a]))).resolves.toEqual({ cabinets: { [a.id]: "t1" }, countertops: {} });
    const args = (rpc.mock.calls[0] as unknown[])[1] as { p_cabinets: { id: string; components: unknown[]; position_x_mm: number }[] };
    expect((rpc.mock.calls[0] as unknown[])[0]).toBe("save_room_layout");
    expect(args.p_cabinets[0]).toMatchObject({ id: a.id, position_x_mm: 0 });
    expect(args.p_cabinets[0].components.length).toBeGreaterThan(0);
  });

  it("skips unchanged rows", async () => {
    const rpc = mockRpc({ data: { cabinets: {}, countertops: {} } });
    await saveFurnitureLayout(input([base(0)], false));
    expect(((rpc.mock.calls[0] as unknown[])[1] as { p_cabinets: unknown[] }).p_cabinets).toEqual([]);
  });

  it("never saves invalid placements, configurations or material references", async () => {
    const rpc = mockRpc({});
    const blocking = base(2100); // in front of the door
    expect(await saveFurnitureLayout(input([blocking]))).toMatchObject({ error: expect.stringMatching(/bllokon një derë/) });
    const bad = base(0);
    expect(await saveFurnitureLayout(input([{ ...bad, config: { ...bad.config, width: 20 } }]))).toMatchObject({ error: expect.stringMatching(/konfigurim të pavlefshëm/) });
    const fake = base(0);
    expect(await saveFurnitureLayout(input([{ ...fake, config: { ...fake.config, materials: { ...fake.config.materials, body: "made-up" } } }]))).toMatchObject({ error: expect.stringMatching(/material i panjohur/) });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports conflicts and refuses users without staff access", async () => {
    mockRpc({ error: { code: "40001" } });
    expect(await saveFurnitureLayout(input([base(0)]))).toMatchObject({ conflict: true });
    session.getCurrentUser.mockResolvedValue({ id: "c", email: "c@x.io", fullName: null, isActive: true, roles: ["client"] });
    expect(await saveFurnitureLayout(input([base(0)]))).toMatchObject({ error: expect.stringMatching(/Nuk ke leje/) });
  });

  it("duplicates get their own configuration id", () => {
    const a = base(0);
    const r = duplicateCabinet(layout([a]), a.id, "dup")!;
    expect(r.cabinet.config.id).toBe("dup");
    expect(r.cabinet.placement.xMm).toBe(cabinetExtents(a.config).width);
  });
});
