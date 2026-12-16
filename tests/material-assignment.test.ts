import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cabinetConfigSchema, createDefaultConfig, generateCabinet, resolveFinishColor, resolveMaterialId, type CabinetConfig } from "@/engines/cabinet";
import { collectParts, DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, manufacturingInputHash, type ManufacturingInput } from "@/engines/manufacturing";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { newCabinet, setFinish, WHOLE_CABINET_SLOTS } from "@/features/furniture/layout/ops";
import { placedCabinetToRpcRow, rowToPlacedCabinet, type PlacedFurnitureRow } from "@/features/furniture/layout/persistence";
import { generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { buildCatalog, findMaterial, groupOf, PREVIEW_CATALOG, searchMaterials, type CatalogMaterial } from "@/features/furniture/materials/catalog";
import { loadMaterialCatalog } from "@/features/furniture/materials/load-catalog";
import { partFinish } from "@/features/furniture/visualization/finishes";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import type { RoomDocument } from "@/features/rooms/types";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
const CAB = "33333333-3333-4333-8333-333333333333";

const room = (): RoomDocument => {
  let w = 0;
  return { id: ROOM, projectId: PROJECT, name: "Kitchen", roomType: "kitchen", ceilingHeightMm: 2600, walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`), openings: [], obstacles: [] };
};

function generated(config: CabinetConfig) {
  const r = generateCabinet(config);
  if (!r.ok) throw new Error(r.errors[0].message);
  return r.cabinet;
}

const dbMaterial = (m: Partial<CatalogMaterial> & Pick<CatalogMaterial, "id" | "category">): CatalogMaterial => ({
  name: m.id,
  color: "#808080",
  roughness: 0.5,
  textureUrl: null,
  manufacturer: "Egger",
  productCode: "X1",
  thicknessMm: 18,
  sheet: { lengthMm: 2800, widthMm: 2070 },
  hasGrain: false,
  prices: [],
  source: "database",
  ...m,
});

// ---------------------------------------------------------------- engine
describe("material slots and colours in the cabinet engine", () => {
  it("reads configurations stored before the new slots existed", () => {
    const old = JSON.parse(JSON.stringify(createDefaultConfig("base_drawer", CAB)));
    for (const k of ["side", "door", "drawerFront", "handle"]) delete old.materials[k];
    delete old.colors;
    const parsed = cabinetConfigSchema.parse(old);
    expect(parsed.materials).toMatchObject({ side: null, door: null, drawerFront: null, handle: null });
    expect(parsed.colors).toEqual({});
  });

  it("rejects malformed colours", () => {
    const c = createDefaultConfig("base_drawer", CAB);
    expect(cabinetConfigSchema.safeParse({ ...c, colors: { front: "red" } }).success).toBe(false);
    expect(cabinetConfigSchema.safeParse({ ...c, colors: { front: "#AABBCC" } }).success).toBe(false);
    expect(cabinetConfigSchema.safeParse({ ...c, colors: { front: "#aabbcc" } }).success).toBe(true);
  });

  it("sides, doors and drawer fronts fall back to body/fronts until they get their own material", () => {
    const c = createDefaultConfig("base_double_door", CAB);
    c.materials.body = "preview:white";
    c.materials.front = "preview:oak";
    expect(resolveMaterialId(c, "side")).toBe("preview:white");
    expect(resolveMaterialId(c, "door")).toBe("preview:oak");
    c.materials.door = "preview:walnut";
    expect(resolveMaterialId(c, "door")).toBe("preview:walnut");
    expect(resolveMaterialId(c, "body")).toBe("preview:white");
  });

  it("a colour is inherited only while the slot has neither material nor colour of its own", () => {
    const c = createDefaultConfig("base_double_door", CAB);
    c.colors = { body: "#ff0000" };
    expect(resolveFinishColor(c, "side")).toBe("#ff0000");
    c.materials.side = "preview:oak";
    expect(resolveFinishColor(c, "side")).toBeNull();
    expect(resolveFinishColor(c, "door")).toBeNull();
  });

  it("generates parts with their component slot, handle finish and colour note", () => {
    const c = createDefaultConfig("base_drawer", CAB);
    c.materials.body = "preview:white";
    c.materials.drawerFront = "preview:walnut";
    c.materials.handle = "preview:anthracite";
    c.colors = { side: "#2f4a3a" };
    const parts = generated(c).parts;
    const side = parts.find((p) => p.type === "side_left")!;
    expect(side).toMatchObject({ materialSlot: "side", materialId: "preview:white", finishColor: "#2f4a3a" });
    expect(side.notes).toContain("Finish colour #2f4a3a.");
    expect(parts.find((p) => p.type === "drawer_front")).toMatchObject({ materialSlot: "drawerFront", materialId: "preview:walnut", finishColor: null });
    expect(parts.find((p) => p.type === "top" || p.type === "rail_front")).toMatchObject({ materialSlot: "body", finishColor: null });
    const handle = parts.find((p) => p.type === "handle")!;
    expect(handle).toMatchObject({ kind: "hardware", materialSlot: "handle", materialId: "preview:anthracite" });
  });

  it("materials never change dimensions", () => {
    const c = createDefaultConfig("base_double_door", CAB);
    const before = generated(c).parts.map((p) => [p.key, p.length, p.width, p.thickness]);
    c.materials.door = "preview:walnut";
    c.colors = { body: "#123456" };
    expect(generated(c).parts.map((p) => [p.key, p.length, p.width, p.thickness])).toEqual(before);
  });
});

// ---------------------------------------------------------------- layout ops and editor store
describe("applying materials in the editor", () => {
  const doc = (): LayoutDocument => ({ projectId: PROJECT, roomId: ROOM, cabinets: [newCabinet("base_double_door", CAB, "Sink run", { xMm: 0, yMm: 0 })], countertops: [] });

  it("Apply to selected component changes only that slot", () => {
    const d0 = doc();
    const d1 = setFinish(d0, CAB, ["door"], { materialId: "preview:walnut", color: null });
    const m = d1.cabinets[0].config.materials;
    expect(m.door).toBe("preview:walnut");
    expect([m.body, m.side, m.front, m.shelf, m.back]).toEqual([null, null, null, null, null]);
    expect(setFinish(d1, CAB, ["door"], { materialId: "preview:walnut", color: null })).toBe(d1); // unchanged: same object
  });

  it("Apply to entire cabinet sets every visible board slot but keeps drawer boxes, handles and banding", () => {
    let d = setFinish(doc(), CAB, ["handle"], { materialId: "preview:anthracite" });
    d = setFinish(d, CAB, ["door"], { color: "#22304a" });
    d = setFinish(d, CAB, WHOLE_CABINET_SLOTS, { materialId: "preview:oak", color: null });
    const c = d.cabinets[0].config;
    for (const s of WHOLE_CABINET_SLOTS) expect(c.materials[s]).toBe("preview:oak");
    expect(c.materials.handle).toBe("preview:anthracite");
    expect(c.materials.drawerBox).toBeNull();
    expect(c.colors).toEqual({});
  });

  it("colours are set and cleared per slot; edge banding takes no colour", () => {
    let d = setFinish(doc(), CAB, ["front", "edgeBanding"], { color: "#A3B39C" });
    expect(d.cabinets[0].config.colors).toEqual({ front: "#a3b39c" });
    d = setFinish(d, CAB, ["front"], { color: null });
    expect(d.cabinets[0].config.colors).toEqual({});
  });

  beforeEach(() => {
    useLayoutEditor.getState().load(room(), { cabinets: [{ cabinet: doc().cabinets[0], updatedAt: "2026-12-16T10:00:00Z" }], countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
  });

  it("preview changes the rendered layout only; apply is one undoable step", () => {
    const s = useLayoutEditor.getState();
    const before = s.doc!;
    s.setPreview(setFinish(before, CAB, ["door"], { materialId: "preview:walnut" }));
    expect(useLayoutEditor.getState().doc).toBe(before);
    expect(useLayoutEditor.getState().preview!.cabinets[0].config.materials.door).toBe("preview:walnut");
    s.setPreview(null); // cancel
    expect(useLayoutEditor.getState().doc).toBe(before);

    expect(s.setCabinetFinish(CAB, ["door"], { materialId: "preview:walnut", color: "#22304a" })).toBe(true);
    const after = useLayoutEditor.getState();
    expect(after.doc!.cabinets[0].config.materials.door).toBe("preview:walnut");
    expect(after.preview).toBeNull();
    expect(after.revision).not.toBe(after.savedRevision);
    after.undo();
    expect(useLayoutEditor.getState().doc!.cabinets[0].config.materials.door).toBeNull();
  });

  it("materials and colours survive dimension edits", () => {
    const s = useLayoutEditor.getState();
    s.setCabinetFinish(CAB, ["door"], { materialId: "preview:walnut", color: "#22304a" });
    s.setCabinetFinish(CAB, ["body"], { materialId: "preview:white" });
    s.editConfig(CAB, (draft) => {
      draft.width = 700;
      draft.height = 760;
    });
    const c = useLayoutEditor.getState().doc!.cabinets[0].config;
    expect(c.width).toBe(700);
    expect(c.materials).toMatchObject({ door: "preview:walnut", body: "preview:white" });
    expect(c.colors).toEqual({ door: "#22304a" });
    const result = generateCached(c);
    if (!result.ok) throw new Error("invalid");
    expect(result.cabinet.parts.filter((p) => p.type === "door").every((p) => p.materialId === "preview:walnut" && p.finishColor === "#22304a")).toBe(true);
  });

  it("persists material references and colours with the cabinet row and reads them back", () => {
    const s = useLayoutEditor.getState();
    s.setCabinetFinish(CAB, ["door"], { materialId: "preview:walnut", color: "#22304a" });
    const cab = useLayoutEditor.getState().doc!.cabinets[0];
    const row = placedCabinetToRpcRow(cab, generated(cab.config), 0, null);
    const json = JSON.parse(JSON.stringify(row)); // what reaches Supabase
    const back = rowToPlacedCabinet({ ...json, room_id: ROOM, updated_at: "t" } as PlacedFurnitureRow)!;
    expect(back.config.materials.door).toBe("preview:walnut");
    expect(back.config.colors).toEqual({ door: "#22304a" });
    expect(json.components.find((p: { type: string }) => p.type === "door")).toMatchObject({ materialId: "preview:walnut", finishColor: "#22304a" });
  });
});

// ---------------------------------------------------------------- rendering
describe("rendered finishes", () => {
  const door = (config: CabinetConfig) => generated(config).parts.find((p) => p.type === "door")!;

  it("a custom colour replaces the material colour and keeps its surface", () => {
    const c = createDefaultConfig("base_single_door", CAB);
    c.materials.door = "preview:oak";
    c.colors = { door: "#22304a" };
    const p = door(c);
    const f = partFinish(p, findMaterial(PREVIEW_CATALOG, p.materialId));
    expect(f).toMatchObject({ surface: "wood", color: "#22304a", texture: "grain" });
  });

  it("material types render with their own properties", () => {
    const part = { kind: "panel" as const, materialSlot: "door" as const };
    const glass = partFinish(part, dbMaterial({ id: "g", category: "glass" }));
    const gloss = partFinish(part, dbMaterial({ id: "a", category: "acrylic", roughness: 0.1 }));
    const steel = partFinish(part, dbMaterial({ id: "s", category: "steel" }));
    const quartz = partFinish(part, dbMaterial({ id: "q", category: "Quartz" }));
    const matte = partFinish(part, dbMaterial({ id: "m", category: "mdf", roughness: 0.9 }));
    expect(glass.opacity).toBeLessThan(1);
    expect(gloss).toMatchObject({ surface: "lacquer", roughness: 0.1 });
    expect(gloss.clearcoat).toBeGreaterThan(0);
    expect(steel.metalness).toBeGreaterThan(0.5);
    expect(quartz.surface).toBe("stone");
    expect(matte).toMatchObject({ surface: "mdf", roughness: 0.9, clearcoat: 0 });
  });

  it("uses the supplier texture untinted when the catalog has one", () => {
    const f = partFinish({ kind: "panel", materialSlot: "front" }, dbMaterial({ id: "t", category: "veneer", color: "#7a5230", textureUrl: "https://x/oak.jpg" }));
    expect(f).toMatchObject({ surface: "wood", textureUrl: "https://x/oak.jpg", color: "#ffffff" });
  });

  it("handles use the handle material, other hardware stays metal", () => {
    const c = createDefaultConfig("base_single_door", CAB);
    c.materials.handle = "preview:walnut";
    const parts = generated(c).parts;
    const handle = parts.find((p) => p.type === "handle")!;
    expect(partFinish(handle, findMaterial(PREVIEW_CATALOG, handle.materialId))).toMatchObject({ surface: "wood", color: "#6b4a34" });
    const leg = parts.find((p) => p.kind === "hardware" && p.type !== "handle");
    if (leg) expect(partFinish(leg, null).surface).toBe("metal");
  });
});

// ---------------------------------------------------------------- catalog
describe("material catalog", () => {
  it("groups catalog categories", () => {
    const g = (category: string, roughness = 0.5) => groupOf({ category, roughness });
    expect([g("hdf"), g("Melamine"), g("HPL"), g("solid wood"), g("veneer"), g("acrylic"), g("glass"), g("aluminium"), g("granite"), g("worktop")]).toEqual([
      "mdf",
      "melamine",
      "laminate",
      "wood",
      "veneer",
      "acrylic",
      "glass",
      "metal",
      "stone",
      "countertop",
    ]);
    expect([g("lacquer", 0.1), g("lacquer", 0.6), g("unknown")]).toEqual(["gloss", "matte", "other"]);
  });

  it("database rows come first and replace preview finishes with the same id", () => {
    const catalog = buildCatalog([dbMaterial({ id: "preview:oak", name: "Egger H3303 Oak", category: "decor" }), dbMaterial({ id: "egger-w980", name: "Egger W980", category: "melamine" })]);
    expect(catalog.isComplete).toBe(true);
    expect(catalog.materials[0].source).toBe("database");
    expect(catalog.materials.filter((m) => m.id === "preview:oak")).toHaveLength(1);
    expect(findMaterial(catalog, "preview:oak")!.name).toBe("Egger H3303 Oak");
    expect(searchMaterials(catalog, "x1", "melamine").map((m) => m.id)).toEqual(["egger-w980"]);
    expect(buildCatalog([]).isComplete).toBe(false);
  });

  it("loads rows and admin prices from Supabase; others get no prices", async () => {
    const rows = [
      { id: "egger-w980", name: "Egger W980", category: "melamine", manufacturer: "Egger", product_code: "W980 ST2", color: "#F2F2EE", roughness: 0.55, texture_url: null, thickness_mm: 18, sheet_length_mm: 2800, sheet_width_mm: 2070, has_grain: false },
      { id: "no-colour", name: "Raw MDF", category: "mdf", manufacturer: null, product_code: null, color: null, roughness: null, texture_url: null, thickness_mm: 19, sheet_length_mm: null, sheet_width_mm: null, has_grain: false },
    ];
    const client = (prices: { data: unknown; error: unknown }) => {
      const chain = (result: unknown) => ({ eq: () => Promise.resolve(result), not: () => Promise.resolve(result) });
      return { from: (t: string) => ({ select: () => (t === "materials" ? chain({ data: rows, error: null }) : chain(prices)) }) } as never;
    };
    const admin = await loadMaterialCatalog(client({ data: [{ material_id: "egger-w980", unit: "m2", unit_cost: "12.5", currency: "EUR" }], error: null }));
    const w980 = findMaterial(admin, "egger-w980")!;
    expect(w980).toMatchObject({ color: "#f2f2ee", productCode: "W980 ST2", sheet: { lengthMm: 2800, widthMm: 2070 }, prices: [{ unit: "m2", unitCost: 12.5, currency: "EUR" }] });
    expect(findMaterial(admin, "no-colour")!.roughness).toBe(0.6);
    expect(findMaterial(admin, "preview:oak")).not.toBeNull(); // stored preview references keep resolving
    const employee = await loadMaterialCatalog(client({ data: [], error: null }));
    expect(findMaterial(employee, "egger-w980")!.prices).toEqual([]);
  });
});

// ---------------------------------------------------------------- manufacturing
describe("manufacturing follows material changes", () => {
  const input = (config: CabinetConfig): ManufacturingInput => ({
    project: { id: PROJECT, name: "P", code: null, version: 1 },
    cabinets: [{ instanceId: CAB, name: "Sink run", config, engineVersion: 1 }],
    countertops: [],
    catalog: {
      materials: ["body-18", "oak-18", "back-8"].map((id) => ({
        id,
        name: id,
        productCode: null,
        category: "melamine",
        thicknessMm: id === "back-8" ? 8 : 18,
        sheet: { length: 2800, width: 2070 },
        hasGrain: false,
        wastePct: 10,
        source: "database" as const,
      })),
      hardware: [],
    },
    settings: DEFAULT_MANUFACTURING_SETTINGS,
  });

  it("a door material or colour change invalidates the calculation and moves the doors to the new board", () => {
    const c = createDefaultConfig("base_double_door", CAB);
    c.materials = { ...c.materials, body: "body-18", front: "body-18", back: "back-8" };
    const before = manufacturingInputHash(input(c));
    const withOak = { ...c, materials: { ...c.materials, door: "oak-18" } };
    expect(manufacturingInputHash(input(withOak))).not.toBe(before);
    expect(manufacturingInputHash(input({ ...c, colors: { door: "#22304a" } }))).not.toBe(before);

    const bom = generateManufacturing(input(withOak)).bom.filter((b) => b.kind === "board");
    const oak = bom.find((b) => b.itemId === "oak-18")!;
    const doors = collectParts(input(withOak).cabinets, []).parts.filter((p) => p.type === "door");
    expect(doors.every((p) => p.materialId === "oak-18")).toBe(true);
    expect(oak.netAreaM2).toBeCloseTo(doors.reduce((s, p) => s + (p.cutLength * p.cutWidth) / 1e6, 0), 3);
    expect(bom.find((b) => b.itemId === "body-18")).toBeDefined(); // body keeps its board
  });
});
