import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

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

import { DEFAULT_MANUFACTURING_SETTINGS } from "@/engines/manufacturing";
import { saveFurnitureLayout } from "@/features/furniture/actions/layout-actions";
import { buildSavePayload, useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { generateCountertops } from "@/features/furniture/layout/countertops";
import {
  addObject,
  cabinetNiches,
  fitsCabinetNiche,
  newRoomObject,
  objectBox,
  rotateObject,
  snapObject,
  supportingCountertop,
} from "@/features/furniture/layout/objects";
import { newCabinet } from "@/features/furniture/layout/ops";
import { roomObjectToRpcRow, rowToRoomObject, rowsToLayout, type RoomObjectRow } from "@/features/furniture/layout/persistence";
import { boxCenter, cabinetBox, countertopBox } from "@/features/furniture/layout/placement";
import { DEFAULT_SNAP } from "@/features/furniture/layout/snapping";
import type { LayoutDocument, PlacedCabinet, RoomObject } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { OBJECT_CATALOG, getCatalogObject, objectSize } from "@/features/furniture/objects/catalog";
import { groupObjectsForLibrary } from "@/features/furniture/objects/library";
import { buildWalkWorld } from "@/features/furniture/visualization/walk-collision";
import { loadManufacturingInput } from "@/features/manufacturing/queries/manufacturing-queries";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import { buildRoomModel } from "@/features/rooms/three/room-model";
import type { RoomDocument } from "@/features/rooms/types";

// ---------------------------------------------------------------- fixtures
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

/** 4000 × 3000 mm rectangle; wall 1 runs along y = 0 (the back of cabinets at rotation 0). */
function room(): RoomDocument {
  let w = 0;
  return { id: ROOM, projectId: PROJECT, name: "Kuzhina", roomType: "kitchen", ceilingHeightMm: 2600, walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`), openings: [], obstacles: [] };
}

const layout = (cabinets: PlacedCabinet[] = [], objects: RoomObject[] = []): LayoutDocument => ({ projectId: PROJECT, roomId: ROOM, cabinets, countertops: [], objects });
const object = (catalogId: string, x = 1000, y = 1000, extra: Partial<RoomObject["placement"]> = {}) => newRoomObject(catalogId, uuid(), catalogId, 2600, { xMm: x, yMm: y, ...extra })!;
const cabinet = (type: Parameters<typeof newCabinet>[0], x: number, y = 0) => newCabinet(type, uuid(), `${type} ${seq}`, { xMm: x, yMm: y });
/** A layout with countertops generated over its base cabinets. */
function withTops(doc: LayoutDocument): LayoutDocument {
  return { ...doc, countertops: generateCountertops(doc, uuid) };
}
const issueKinds = (doc: LayoutDocument) => validateLayout(roomContext(room()), doc).map((i) => i.kind);

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue({ id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] });
});

// ---------------------------------------------------------------- catalog
type CatalogJson = { id: string; name: string; category: string; mounting: string; file: string; sizeMm: { width: number; height: number; depth: number } }[];
const MOUNTING: Record<string, string> = { floor: "floor", niche: "built-in-niche", wall: "wall", worktop: "on-worktop", ceiling: "ceiling" };

/** Bounds of a GLB from its accessors' min/max plus node translations (mm, rounded). */
function glbBounds(path: string): { min: number[]; max: number[] } {
  const buf = readFileSync(path);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8")) as {
    nodes: { mesh?: number; translation?: number[] }[];
    meshes: { primitives: { attributes: { POSITION: number } }[] }[];
    accessors: { min: number[]; max: number[] }[];
  };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const n of json.nodes) {
    if (n.mesh === undefined) continue;
    const t = n.translation ?? [0, 0, 0];
    for (const p of json.meshes[n.mesh].primitives) {
      const a = json.accessors[p.attributes.POSITION];
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], a.min[k] + t[k]);
        max[k] = Math.max(max[k], a.max[k] + t[k]);
      }
    }
  }
  return { min: min.map((v) => Math.round(v * 1000)), max: max.map((v) => Math.round(v * 1000)) };
}

describe("object catalog", () => {
  const json = JSON.parse(readFileSync(join(process.cwd(), "public/models/objekte/catalog.json"), "utf8")) as CatalogJson;

  const imported = JSON.parse(readFileSync(join(process.cwd(), "scripts/models/decor.json"), "utf8")) as { id: string; name: string; source: string }[];

  it("has the 38 generated and 42 imported objects with unique ids, Albanian names and files on disk", () => {
    expect(OBJECT_CATALOG).toHaveLength(38 + 42);
    expect(new Set(OBJECT_CATALOG.map((o) => o.id)).size).toBe(38 + 42);
    for (const o of OBJECT_CATALOG) {
      expect(existsSync(join(process.cwd(), "public", o.glb)), o.glb).toBe(true);
      expect(existsSync(join(process.cwd(), "public", o.thumbnail)), o.thumbnail).toBe(true);
    }
  });

  it("gives every downloaded model a credit, and keeps it small", () => {
    const credits = readFileSync(join(process.cwd(), "public/models/CREDITS.md"), "utf8");
    expect(credits).toContain("Amazon.com");
    expect(credits).toContain("https://creativecommons.org/licenses/by/4.0/");
    for (const m of imported) {
      expect(getCatalogObject(m.id)?.name).toBe(m.name);
      expect(credits).toContain(`| \`objekte/${m.id}.glb\` | ${m.name} | ${m.source} |`);
      const file = readFileSync(join(process.cwd(), "public", getCatalogObject(m.id)!.glb));
      expect(file.byteLength, m.id).toBeLessThanOrEqual(1_000_000);
      const { meshes, accessors } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString("utf8")) as { meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] };
      expect(meshes.flatMap((x) => x.primitives).reduce((sum, p) => sum + accessors[p.indices].count / 3, 0), m.id).toBeLessThanOrEqual(20_000);
    }
  });

  it("matches catalog.json (name, category, mounting, size) for every generated model; the others are imported", () => {
    expect([...json, ...imported].map((j) => j.id).sort()).toEqual(OBJECT_CATALOG.map((o) => o.id).sort());
    for (const j of json) {
      const o = getCatalogObject(j.id)!;
      expect(o).toMatchObject({ name: j.name, category: j.category, mounting: MOUNTING[j.mounting], glb: j.file });
      expect(objectSize(o)).toEqual(j.sizeMm);
    }
  });

  it("stores the bounds of each GLB (update them when a model is replaced)", () => {
    for (const o of OBJECT_CATALOG) {
      const b = glbBounds(join(process.cwd(), "public", o.glb));
      for (let k = 0; k < 3; k++) {
        expect(Math.abs(b.min[k] - o.bounds.min[k]), `${o.id} min[${k}]`).toBeLessThanOrEqual(1);
        expect(Math.abs(b.max[k] - o.bounds.max[k]), `${o.id} max[${k}]`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("derives the origin from the mounting and walking from the object", () => {
    expect(getCatalogObject("lavaman-rubinet")?.origin).toBe("worktop-surface");
    expect(getCatalogObject("llambe-varur")?.origin).toBe("ceiling");
    expect(getCatalogObject("furre-60")?.origin).toBe("back-left-bottom");
    expect(getCatalogObject("karrige")?.blocksWalking).toBe(true);
    expect(getCatalogObject("spot")?.blocksWalking).toBe(false);
  });

  it("groups the library by category and searches without diacritics", () => {
    expect(groupObjectsForLibrary("").map((g) => g.label)).toEqual(["Pajisje", "Mobilie", "Dekor", "Ndriçim"]);
    expect(groupObjectsForLibrary("furre").flatMap((g) => g.objects.map((o) => o.id))).toEqual(["furre-60", "furre-zeze-60", "furre-kompakte-45"]);
    expect(groupObjectsForLibrary("zzz")).toEqual([]);
  });
});

// ---------------------------------------------------------------- placement
describe("object placement", () => {
  it("builds the box from the catalog bounds, including parts behind the origin", () => {
    const sink = object("lavaman-rubinet", 1000, 1000, { elevationMm: 918 });
    expect(objectBox(sink)).toEqual({ origin: { x: 985, y: 927 }, rotationDeg: 0, widthMm: 530, depthMm: 538, bottomMm: 718, topMm: 1291 });
    const lamp = object("llambe-varur");
    expect(lamp.placement.elevationMm).toBe(2600);
    expect(objectBox(lamp)).toMatchObject({ bottomMm: 1680, topMm: 2600 });
  });

  it("starts objects at their mounting height", () => {
    expect(object("karrige").placement.elevationMm).toBe(0);
    expect(object("aspirator-60").placement.elevationMm).toBe(1550);
    expect(object("pllake-gatimi-60").placement.elevationMm).toBe(918);
    expect(newRoomObject("nope", uuid(), "x", 2600)).toBeNull();
  });

  it("rotates about the footprint centre", () => {
    const chair = object("karrige", 1000, 1000);
    const before = boxCenter(objectBox(chair)!);
    const after = boxCenter(objectBox({ ...chair, placement: rotateObject(chair, 90) })!);
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.y).toBeCloseTo(before.y, 0);
  });

  it("snaps floor objects to the wall and keeps them on the floor", () => {
    const ctx = roomContext(room());
    const fridge = object("frigorifer-60", 0, 0, { elevationMm: 300 });
    const { placement, wallId } = snapObject(ctx, layout(), fridge, { x: 2000, y: 400 }, DEFAULT_SNAP);
    expect(wallId).toBe("wall-1");
    expect(placement).toMatchObject({ yMm: 0, elevationMm: 0, rotationDeg: 0 });
  });

  it("puts ceiling objects at the ceiling and wall objects keep their height", () => {
    const ctx = roomContext(room());
    expect(snapObject(ctx, layout(), object("spot"), { x: 2000, y: 1500 }, DEFAULT_SNAP).placement.elevationMm).toBe(2600);
    const tv = object("tv-65", 0, 0, { elevationMm: 1000 });
    expect(snapObject(ctx, layout(), tv, { x: 2000, y: 50 }, DEFAULT_SNAP).placement).toMatchObject({ yMm: 0, elevationMm: 1000 });
  });

  it("snaps an oven into the niche of an oven cabinet", () => {
    const oven = cabinet("base_oven", 1000);
    const doc = layout([oven]);
    const niche = cabinetNiches(oven)[0];
    expect(niche).toBeDefined();
    const appliance = object("furre-60", 0, 1500);
    const { placement } = snapObject(roomContext(room()), doc, appliance, boxCenter(cabinetBox(oven)), DEFAULT_SNAP);
    const placed = { ...appliance, placement };
    expect(placement.rotationDeg).toBe(oven.placement.rotationDeg);
    expect(fitsCabinetNiche(placed, oven)).toBe(true);
    expect(issueKinds(addObject(doc, placed))).toEqual([]);
  });

  it("snaps a hob onto the countertop, centred over the oven cabinet below", () => {
    const doc = withTops(layout([cabinet("base_drawer", 0), cabinet("base_oven", 600), cabinet("base_drawer", 1200)]));
    const hob = object("pllake-gatimi-60", 0, 1500);
    const ovenBox = cabinetBox(doc.cabinets[1]);
    const { placement } = snapObject(roomContext(room()), doc, hob, { x: boxCenter(ovenBox).x + 80, y: 300 }, DEFAULT_SNAP);
    const placed = { ...hob, placement };
    expect(placement.elevationMm).toBe(countertopBox(doc.countertops[0]).topMm);
    expect(boxCenter(objectBox(placed)!).x).toBeCloseTo(boxCenter(ovenBox).x, 0);
    expect(supportingCountertop(placed, doc)).toBe(doc.countertops[0].id);
    expect(issueKinds(addObject(doc, placed))).toEqual([]);
  });
});

// ---------------------------------------------------------------- collisions
describe("object collisions", () => {
  it("reports an object overlapping a cabinet", () => {
    const doc = layout([cabinet("base_drawer", 1000)], [object("karrige", 1100, 100)]);
    expect(issueKinds(doc)).toContain("overlap");
  });

  it("accepts the overlap only when the user allows it", () => {
    const chair = { ...object("karrige", 1100, 100), allowOverlap: true };
    expect(issueKinds(layout([cabinet("base_drawer", 1000)], [chair]))).not.toContain("overlap");
  });

  it("rejects an oven in a cabinet without a niche", () => {
    const doors = cabinet("base_single_door", 1000);
    const oven = object("furre-60", 1002, 0, { elevationMm: 100 });
    expect(issueKinds(layout([doors], [oven]))).toContain("overlap");
  });

  it("requires on-worktop objects to stand on a countertop", () => {
    expect(issueKinds(layout([], [object("lavaman-rubinet", 1000, 1000)]))).toContain("support");
  });

  it("lets a pendant lamp hang over a dining table", () => {
    const table = object("tavoline-buke-180", 1000, 1000);
    const lamp = object("llambe-varur", 1700, 1300);
    expect(issueKinds(layout([], [table, lamp]))).toEqual([]);
  });

  it("checks walls and the ceiling like cabinets", () => {
    expect(issueKinds(layout([], [object("frigorifer-60", -300, 1000)]))).toContain("wall");
    expect(issueKinds(layout([], [object("tv-65", 1000, 0, { elevationMm: 2000 })]))).toContain("outside");
  });

  it("reports objects whose catalog entry no longer exists instead of dropping them", () => {
    const ghost: RoomObject = { id: uuid(), catalogId: "removed-model", name: "Model i vjetër", placement: { xMm: 0, yMm: 0, elevationMm: 0, rotationDeg: 0 }, allowOverlap: false };
    expect(issueKinds(layout([], [ghost]))).toEqual(["unknown"]);
  });

  it("blocks walking only for objects that reach the body", () => {
    const model = buildRoomModel(room());
    if (!model.ok) throw new Error("room model");
    const chair = object("karrige", 1000, 1000);
    const spot = object("spot", 2000, 1000);
    const hob = object("pllake-gatimi-60", 3000, 1000);
    const ids = buildWalkWorld(model.model, layout([], [chair, spot, hob])).colliders.map((c) => c.id);
    expect(ids).toContain(`object:${chair.id}`);
    expect(ids).not.toContain(`object:${spot.id}`);
    expect(ids).not.toContain(`object:${hob.id}`);
  });
});

// ---------------------------------------------------------------- persistence
describe("object persistence", () => {
  const row: RoomObjectRow = { id: uuid(), catalog_id: "karrige", name: "Karrige 1", position_x_mm: 100, position_y_mm: 200, elevation_mm: 0, rotation_deg: "90.000", allow_overlap: false, updated_at: "t1" };

  it("maps rows to objects and back to RPC rows", () => {
    const o = rowToRoomObject(row);
    expect(o).toEqual({ id: row.id, catalogId: "karrige", name: "Karrige 1", placement: { xMm: 100, yMm: 200, elevationMm: 0, rotationDeg: 90 }, allowOverlap: false });
    expect(roomObjectToRpcRow(o, 3, "t1")).toEqual({
      id: row.id,
      catalog_id: "karrige",
      name: "Karrige 1",
      position_x_mm: 100,
      position_y_mm: 200,
      elevation_mm: 0,
      rotation_deg: 90,
      allow_overlap: false,
      sort_order: 3,
      expected_updated_at: "t1",
    });
  });

  it("loads objects with the layout and keeps unknown ones", () => {
    const stored = rowsToLayout(ROOM, [], [], [row, { ...row, id: uuid(), catalog_id: "removed-model" }]);
    expect(stored.objects?.map((o) => o.object.catalogId)).toEqual(["karrige", "removed-model"]);
    expect(stored.objects?.[0].updatedAt).toBe("t1");
  });

  it("sends only changed objects and the removed ones", () => {
    const kept = rowToRoomObject(row);
    const removed = { ...kept, id: uuid() };
    const added = object("spot");
    const payload = buildSavePayload({
      doc: layout([], [kept, added]),
      baseline: { cabinets: {}, countertops: {}, objects: { [kept.id]: { updatedAt: "t1", snapshot: kept }, [removed.id]: { updatedAt: "t0", snapshot: removed } } },
    })!;
    expect(payload.objects.map((o) => [o.id, o.changed, o.expectedUpdatedAt])).toEqual([
      [kept.id, false, "t1"],
      [added.id, true, null],
    ]);
    expect(payload.deletedObjectIds).toEqual([removed.id]);
  });
});

// ---------------------------------------------------------------- save action
describe("saving objects", () => {
  function mockRpc(data: unknown) {
    const rpc = vi.fn(async () => ({ data, error: null }));
    supabaseServer.createClient.mockResolvedValue({ rpc });
    roomQueries.getRoomDocument.mockResolvedValue({ doc: room(), updatedAt: "r" });
    return rpc;
  }
  const input = (objects: RoomObject[], deletedObjectIds: string[] = []) => ({
    projectId: PROJECT,
    roomId: ROOM,
    cabinets: [],
    countertops: [],
    deletedCabinetIds: [],
    deletedCountertopIds: [],
    objects: objects.map((o) => ({ ...o, expectedUpdatedAt: null, changed: true })),
    deletedObjectIds,
  });

  it("writes objects with the room layout in one RPC", async () => {
    const chair = object("karrige");
    const gone = uuid();
    const rpc = mockRpc({ cabinets: {}, countertops: {}, objects: { [chair.id]: "t1" } });
    await expect(saveFurnitureLayout(input([chair], [gone]))).resolves.toEqual({ cabinets: {}, countertops: {}, objects: { [chair.id]: "t1" } });
    const [name, args] = rpc.mock.calls[0] as unknown as [string, { p_objects: { id: string; catalog_id: string }[]; p_deleted_object_ids: string[] }];
    expect(name).toBe("save_room_layout");
    expect(args.p_objects).toEqual([expect.objectContaining({ id: chair.id, catalog_id: "karrige", sort_order: 0 })]);
    expect(args.p_deleted_object_ids).toEqual([gone]);
  });

  it("never saves unknown catalog ids or colliding objects", async () => {
    const rpc = mockRpc({ cabinets: {}, countertops: {}, objects: {} });
    const unknown = { ...object("karrige"), catalogId: "removed-model" };
    expect(await saveFurnitureLayout(input([unknown]))).toMatchObject({ error: expect.stringMatching(/katalog/) });
    expect(await saveFurnitureLayout(input([{ ...object("karrige"), catalogId: "Bad Id" }]))).toMatchObject({ error: expect.stringMatching(/nuk është e vlefshme/) });
    const a = object("tavoline-buke-180", 1000, 1000);
    const b = object("tavoline-buke-180", 1200, 1100);
    expect(await saveFurnitureLayout(input([a, b]))).toMatchObject({ error: expect.stringMatching(/mbivendoset/) });
    expect(rpc).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------- manufacturing
describe("objects are never manufactured", () => {
  it("the manufacturing input does not read room objects", async () => {
    const tables: string[] = [];
    const chain = (): unknown =>
      new Proxy(
        {},
        {
          get: (_t, prop) => {
            if (prop === "then") return (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
            if (prop === "maybeSingle" || prop === "single") return async () => ({ data: null, error: null });
            return () => chain();
          },
        },
      );
    const supabase = {
      from: (t: string) => {
        tables.push(t);
        return chain();
      },
      rpc: async () => ({ data: null, error: null }),
    };
    const { input } = await loadManufacturingInput(supabase as never, { id: PROJECT, name: "P", code: null }, DEFAULT_MANUFACTURING_SETTINGS);
    expect(tables).not.toContain("room_objects");
    expect(input.cabinets).toEqual([]);
  });
});

// ---------------------------------------------------------------- editor
describe("editor: objects", () => {
  const editor = () => useLayoutEditor.getState();
  function load(objects: RoomObject[] = []) {
    editor().load(room(), { cabinets: [], countertops: [], unplaced: [], objects: objects.map((object) => ({ object, updatedAt: "t1" })) }, true, PROJECT, PREVIEW_CATALOG);
  }

  it("places an object from the library as one undoable step", () => {
    load();
    editor().startPlacingObject("karrige");
    editor().movePlacing({ x: 2000, y: 1500 });
    expect(editor().placingObject?.issues).toEqual([]);
    expect(editor().commitPlacing()).toBe(true);
    const placed = editor().doc!.objects!;
    expect(placed).toHaveLength(1);
    expect(placed[0].name).toBe("Karrige 1");
    expect(editor().selection).toEqual({ kind: "object", id: placed[0].id });
    editor().undo();
    expect(editor().doc!.objects).toEqual([]);
    editor().redo();
    expect(editor().doc!.objects).toHaveLength(1);
  });

  it("drags, rotates, duplicates and deletes the selected object", () => {
    const chair = object("karrige", 2000, 1500);
    load([chair]);
    editor().select({ kind: "object", id: chair.id });
    editor().beginDrag(chair.id, { x: 2200, y: 1760 });
    editor().dragTo({ x: 2700, y: 1760 });
    editor().endDrag();
    expect(editor().doc!.objects![0].placement.xMm).toBe(2500);
    editor().rotateSelected(90);
    expect(editor().doc!.objects![0].placement.rotationDeg).toBe(90);
    editor().duplicateSelected();
    expect(editor().doc!.objects).toHaveLength(2);
    editor().deleteSelected();
    expect(editor().doc!.objects).toHaveLength(1);
  });

  it("a vase follows the worktop when the cabinet under it goes", () => {
    load();
    const doc = withTops(layout([cabinet("base_drawer", 1000), cabinet("base_drawer", 1600)]));
    expect(editor().apply(() => doc)).toBe(true);
    const top = countertopBox(editor().doc!.countertops[0]);
    const vase = object("vazo-zeze", top.origin.x + 900, 100, { elevationMm: top.topMm });
    expect(editor().apply((d) => ({ ...d, objects: [vase] }))).toBe(true);
    expect(editor().doc!.objects![0].placement).toEqual(vase.placement);
    editor().select({ kind: "cabinet", id: doc.cabinets[1].id });
    editor().deleteSelected();
    expect(editor().doc!.cabinets).toHaveLength(1);
    expect(editor().doc!.objects).toHaveLength(1);
    expect(editor().doc!.objects![0].placement.xMm).toBeLessThan(1600);
    expect(validateLayout(roomContext(room()), editor().doc!)).toEqual([]);
  });

  it("rejects placing an object where it collides", () => {
    load([object("tavoline-buke-180", 1000, 1000)]);
    editor().startPlacingObject("karrige");
    editor().movePlacing({ x: 1900, y: 1450 });
    expect(editor().placingObject?.issues.length).toBeGreaterThan(0);
    expect(editor().commitPlacing()).toBe(false);
    expect(editor().doc!.objects).toHaveLength(1);
  });
});
