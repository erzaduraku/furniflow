import { describe, expect, it } from "vitest";

import {
  WORKSHOP_MATERIALS,
  cabinetConfigSchema,
  createDefaultConfig,
  createPresetConfig,
  generateCabinet,
  resolveMaterial,
  type CabinetConfig,
  type RoomMaterialDefaults,
} from "@/engines/cabinet";
import {
  DEFAULT_MANUFACTURING_SETTINGS,
  generateManufacturing,
  type CountertopSource,
  type ManufacturingCatalog,
  type ManufacturingMaterial,
  type MaterialCategory,
} from "@/engines/manufacturing";
import { applyMaterialToPicks, setRoomDefault } from "@/features/furniture/layout/material-picks";
import { generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG, findMaterial } from "@/features/furniture/materials/catalog";
import { isMaterialValidFor, readRoomMaterialDefaults, roomMaterialDefaultsSchema } from "@/features/furniture/materials/validity";
import { designMaterialIds, parseDesignSnapshot } from "@/features/portal/snapshot";
import { generateQuotationLines, type PricingConfig } from "@/features/quotations/pricing/engine";

// ---------------------------------------------------------------------------- fixtures

const board = (id: string, thicknessMm = 18, category: MaterialCategory = "melamine"): ManufacturingMaterial => ({
  id,
  name: id,
  productCode: `PC-${id}`,
  category,
  thicknessMm,
  sheet: { length: 2800, width: 2070 },
  hasGrain: false,
  wastePct: 10,
  source: "database",
});

const CATALOG: ManufacturingCatalog = {
  materials: [
    board(WORKSHOP_MATERIALS.body),
    board(WORKSHOP_MATERIALS.back, 3, "hdf"),
    board("room-front"),
    board("room-body"),
    board("room-plinth"),
    board("cab-oak"),
    board("part-walnut"),
    board("room-top", 12, "worktop"),
    board("own-top", 38, "worktop"),
    { id: "abs-1", name: "ABS", productCode: "ABS", category: "edge_banding", thicknessMm: 1, sheet: null, hasGrain: false, wastePct: 5, source: "database" },
  ],
  hardware: [],
};

const PRICING: PricingConfig = {
  currency: "EUR",
  marginPct: "25",
  laborHourlyRate: null,
  laborMinutesPerPart: null,
  laborMinutesPerCabinet: null,
  includeInstallation: false,
  installationPerCabinet: null,
  installationPerCountertop: null,
  includeTransport: false,
  transportCost: null,
  extras: [],
};

const ROOM: RoomMaterialDefaults = { front: "room-front", body: "room-body", plinth: "room-plinth", countertop: "room-top" };

function cabinet(patch: Partial<CabinetConfig> = {}, materials: Partial<CabinetConfig["materials"]> = {}): CabinetConfig {
  const c = createDefaultConfig("base_double_door", "c1");
  return { ...c, base: { type: "plinth", height: 100 }, materials: { ...c.materials, edgeBanding: "abs-1", ...materials }, ...patch };
}

const top = (materialId: string | null, room?: RoomMaterialDefaults): CountertopSource => ({
  id: "t1",
  name: "Banaku",
  lengthMm: 1200,
  depthMm: 600,
  thicknessMm: 38,
  overhang: { front: 20, back: 0, left: 0, right: 0 },
  materialId,
  ...(room ? { roomMaterials: room } : {}),
});

type Seen = { door: string | null; side: string | null; plinth: string | null; back: string | null; countertop: string | null };

/**
 * The material of each part as every consumer sees it: 2D/3D preview (generateCached → part.materialId), cut list
 * (manufacturing parts), production order (cutting list rows of the snapshot) and quotation (priced BOM lines).
 */
function everywhere(config: CabinetConfig, room: RoomMaterialDefaults | undefined, countertopMaterial: string | null): Record<string, Seen> {
  const preview = generateCached(config, room);
  if (!preview.ok) throw new Error(preview.errors[0]?.message);
  const byType = (parts: { type: string; materialId: string | null }[]) => (type: string) => parts.find((p) => p.type === type)?.materialId ?? null;
  const fromPreview = byType(preview.cabinet.parts);

  const result = generateManufacturing({
    project: { id: "p1", name: "Kitchen", code: null, version: 1 },
    cabinets: [{ instanceId: "c1", name: "C1", config, engineVersion: 1, ...(room ? { roomMaterials: room } : {}) }],
    countertops: [top(countertopMaterial, room)],
    catalog: CATALOG,
    settings: DEFAULT_MANUFACTURING_SETTINGS,
  });
  const cut = byType(result.parts);
  const production = byType(result.cuttingList.map((r) => ({ type: r.partType, materialId: r.materialId })));
  const quoted = new Set(generateQuotationLines(result, [], PRICING).lines.flatMap((l) => result.bom.filter((b) => `bom:${b.key}` === l.sourceReference).map((b) => b.itemId)));
  const quotation = (type: string) => {
    const id = cut(type);
    return id && quoted.has(id) ? id : null;
  };

  const view = (get: (type: string) => string | null, countertop: string | null): Seen => ({
    door: get("door"),
    side: get("side_left"),
    plinth: get("plinth"),
    back: get("back"),
    countertop,
  });
  const tops = (get: (type: string) => string | null) => get("countertop");
  return {
    preview: view(fromPreview, resolveMaterial({ part: "countertop", materialId: countertopMaterial }, null, room)),
    cutList: view(cut, tops(cut)),
    production: view(production, tops(production)),
    quotation: view(quotation, tops(quotation)),
  };
}

function expectSame(seen: Record<string, Seen>, expected: Seen) {
  for (const [consumer, value] of Object.entries(seen)) expect({ consumer, ...value }).toEqual({ consumer, ...expected });
}

// ---------------------------------------------------------------------------- priority rule

describe("material priority: part > cabinet > room > workshop default (same everywhere)", () => {
  it("workshop default when nothing is chosen", () => {
    expectSame(everywhere(cabinet(), undefined, null), {
      door: null,
      side: WORKSHOP_MATERIALS.body,
      plinth: WORKSHOP_MATERIALS.body,
      back: WORKSHOP_MATERIALS.back,
      countertop: null,
    });
  });

  it("room default beats the workshop default", () => {
    expectSame(everywhere(cabinet(), ROOM, null), {
      door: "room-front",
      side: "room-body",
      plinth: "room-plinth",
      back: WORKSHOP_MATERIALS.back,
      countertop: "room-top",
    });
  });

  it("cabinet override beats the room default (visible boards only)", () => {
    expectSame(everywhere(cabinet({ cabinetMaterial: "cab-oak" }), ROOM, null), {
      door: "cab-oak",
      side: "cab-oak",
      plinth: "room-plinth",
      back: WORKSHOP_MATERIALS.back,
      countertop: "room-top",
    });
  });

  it("part override beats the cabinet override", () => {
    expectSame(everywhere(cabinet({ cabinetMaterial: "cab-oak" }, { front: "part-walnut" }), ROOM, "own-top"), {
      door: "part-walnut",
      side: "cab-oak",
      plinth: "room-plinth",
      back: WORKSHOP_MATERIALS.back,
      countertop: "own-top",
    });
  });

  it("plinth: room Bazamenti > cabinet body > workshop default", () => {
    const c = cabinet({}, { body: "part-walnut" });
    expect(resolveMaterial({ part: "plinth" }, c, ROOM)).toBe("room-plinth");
    expect(resolveMaterial({ part: "plinth" }, cabinet({ cabinetMaterial: "cab-oak" }), ROOM)).toBe("room-plinth");
    expect(resolveMaterial({ part: "plinth" }, c, { body: "room-body" })).toBe("part-walnut");
    expect(resolveMaterial({ part: "plinth" }, cabinet(), { body: "room-body" })).toBe("room-body");
    expect(resolveMaterial({ part: "plinth" }, cabinet(), null)).toBe(WORKSHOP_MATERIALS.body);
  });

  it("room body = walnut, one cabinet explicitly white: that cabinet stays white", () => {
    const room: RoomMaterialDefaults = { body: "preview:walnut" };
    // A workshop preset (the case the legacy clean-up looks at) with an explicit white body.
    const preset = createPresetConfig("kutia-baze", "c1")!;
    const white = { ...preset, materials: { ...preset.materials, body: WORKSHOP_MATERIALS.body } };
    const other = cabinet({ id: "c2" });
    const parsed = cabinetConfigSchema.parse(white);
    expect(resolveMaterial({ part: "side" }, parsed, room)).toBe(WORKSHOP_MATERIALS.body);
    expect(resolveMaterial({ part: "side" }, cabinetConfigSchema.parse(other), room)).toBe("preview:walnut");
    const result = generateCabinet(white, { room });
    if (!result.ok) throw new Error("invalid");
    expect(result.cabinet.parts.find((p) => p.type === "side_left")?.materialId).toBe(WORKSHOP_MATERIALS.body);
  });

  it("legacy preset copies of the workshop boards are dropped once when read; marked configs keep them", () => {
    const preset = createPresetConfig("kutia-baze", "c3")!;
    // A configuration saved before the change: no marker, workshop boards written by the preset.
    const { materialsVersion: _, ...unmarked } = preset;
    const legacy = { ...unmarked, materials: { ...preset.materials, ...WORKSHOP_MATERIALS } };
    const read = cabinetConfigSchema.parse(legacy);
    expect(read.materials.body).toBeNull();
    expect(read.materials.back).toBeNull();
    expect(read.materialsVersion).toBe(2);
    expect(resolveMaterial({ part: "side" }, read, { body: "preview:walnut" })).toBe("preview:walnut");
    // Read again (as saved): nothing more is stripped, so a later explicit choice survives.
    const chosen = cabinetConfigSchema.parse({ ...read, materials: { ...read.materials, body: WORKSHOP_MATERIALS.body } });
    expect(chosen.materials.body).toBe(WORKSHOP_MATERIALS.body);
    // Non-workshop cabinets were never preset-filled: their values are kept.
    const own = cabinetConfigSchema.parse({ ...cabinet({}, { body: WORKSHOP_MATERIALS.body }), materialsVersion: undefined });
    expect(own.materials.body).toBe(WORKSHOP_MATERIALS.body);
  });

  it("the engine without room defaults matches the old per-slot result", () => {
    const c = cabinet({}, { body: "room-body", front: "part-walnut" });
    const result = generateCabinet(c);
    if (!result.ok) throw new Error("invalid");
    expect(result.cabinet.parts.find((p) => p.type === "door")?.materialId).toBe("part-walnut");
    expect(result.cabinet.parts.find((p) => p.type === "side_left")?.materialId).toBe("room-body");
  });
});

// ---------------------------------------------------------------------------- picks, validity, undo

describe("material selection and room defaults in the layout document", () => {
  const doc = (): LayoutDocument => ({
    projectId: "p1",
    roomId: "r1",
    cabinets: [{ id: "c1", name: "C1", config: cabinet(), placement: { xMm: 0, yMm: 0, elevationMm: 0, rotationDeg: 0 }, allowOverlap: false }],
    countertops: [
      { id: "t1", name: "T1", placement: { xMm: 0, yMm: 0, elevationMm: 880, rotationDeg: 0 }, lengthMm: 600, depthMm: 600, thicknessMm: 12, overhang: { front: 20, back: 0, left: 0, right: 0 }, materialId: null, cabinetIds: ["c1"] },
    ],
  });
  const ceramic = findMaterial(PREVIEW_CATALOG, "punetoria:evora-beton")!;
  const white = findMaterial(PREVIEW_CATALOG, "punetoria:iverica-bardhe")!;

  it("ceramics only go to countertops (and walls), never to cabinet parts", () => {
    expect(isMaterialValidFor("countertop", ceramic)).toBe(true);
    expect(isMaterialValidFor("wall", ceramic)).toBe(true);
    expect(isMaterialValidFor("front", ceramic)).toBe(false);
    expect(isMaterialValidFor("floor", ceramic)).toBe(false);
    const result = applyMaterialToPicks(doc(), [{ kind: "part", id: "c1", part: "front" }, { kind: "countertop", id: "t1" }], ceramic);
    expect(result).toMatchObject({ applied: 1, skipped: 1 });
    expect(result.doc.countertops[0]!.materialId).toBe(ceramic.id);
    expect(result.doc.cabinets[0]!.config.materials.front).toBeNull();
  });

  it("a part pick sets the part slot and clears the slots that would hide it", () => {
    const d = doc();
    d.cabinets[0]!.config = { ...d.cabinets[0]!.config, materials: { ...d.cabinets[0]!.config.materials, door: "old" }, colors: { door: "#ff0000" } };
    const result = applyMaterialToPicks(d, [{ kind: "part", id: "c1", part: "front" }], white);
    const config = result.doc.cabinets[0]!.config;
    expect(config.materials.front).toBe(white.id);
    expect(config.materials.door).toBeNull();
    expect(config.colors.door).toBeUndefined();
  });

  it("a cabinet pick sets the cabinet override; documents stay immutable for undo", () => {
    const before = doc();
    const after = applyMaterialToPicks(before, [{ kind: "cabinet", id: "c1" }], white).doc;
    expect(after.cabinets[0]!.config.cabinetMaterial).toBe(white.id);
    expect(before.cabinets[0]!.config.cabinetMaterial).toBeNull();
    const withRoom = setRoomDefault(after, "front", "room-front");
    expect(withRoom.materialDefaults).toEqual({ front: "room-front" });
    expect(after.materialDefaults).toBeUndefined();
    expect(setRoomDefault(withRoom, "front", "room-front")).toBe(withRoom);
    expect(setRoomDefault(withRoom, "front", null).materialDefaults).toEqual({});
  });

  it("room defaults: known keys and catalog ids only, valid for their part", () => {
    const schema = roomMaterialDefaultsSchema(PREVIEW_CATALOG);
    expect(schema.safeParse({ countertop: ceramic.id, body: white.id }).success).toBe(true);
    expect(schema.safeParse({ roof: white.id }).success).toBe(false);
    expect(schema.safeParse({ front: "does-not-exist" }).success).toBe(false);
    expect(schema.safeParse({ front: ceramic.id }).success).toBe(false);
    expect(readRoomMaterialDefaults({ roof: "x" })).toEqual({});
    expect(readRoomMaterialDefaults(null)).toEqual({});
  });
});

// ---------------------------------------------------------------------------- design snapshot

describe("design snapshot carries the room defaults", () => {
  const snapshot = (room: Record<string, unknown>) => ({
    format: 1,
    rooms: [
      {
        room: { id: "r1", project_id: "p1", name: "Kuzhina", room_type: "kitchen", ceiling_height_mm: 2600, ...room },
        walls: [],
        openings: [],
        obstacles: [],
        furniture: [],
        countertops: [],
      },
    ],
  });

  it("reads material_defaults from the published snapshot and lists them as design materials", () => {
    const design = parseDesignSnapshot(snapshot({ material_defaults: { front: "preview:oak", countertop: "punetoria:evora-beton" } }), "2026-12-18T10:00:00Z");
    expect(design?.rooms[0]!.layout.materialDefaults).toEqual({ front: "preview:oak", countertop: "punetoria:evora-beton" });
    expect(designMaterialIds(design!)).toEqual(["preview:oak", "punetoria:evora-beton"]);
  });

  it("snapshots published before room defaults existed still parse (no defaults)", () => {
    const design = parseDesignSnapshot(snapshot({}), "2026-12-18T10:00:00Z");
    expect(design?.rooms[0]!.layout.materialDefaults).toEqual({});
  });
});
