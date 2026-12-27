import { beforeEach, describe, expect, it } from "vitest";

import { WORKSHOP_PRESETS, WORKSHOP_PRESET_GROUPS, createDefaultConfig } from "@/engines/cabinet";
import { baseCabinetSignature, withAutoCountertops } from "@/features/furniture/editor/auto-countertops";
import { buildSavePayload, useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { LIBRARY_GROUP_CHIPS, filterLibrary, groupOfConfig, matchesSearch, presetForCabinetName, sizeInCm, widthOptions } from "@/features/furniture/editor/library-filter";
import { nearestWallGap, placementHintText } from "@/features/furniture/editor/placement-hint";
import { roomContext } from "@/features/furniture/layout/collision";
import { newCabinet } from "@/features/furniture/layout/ops";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { contentBox, shouldAutoFit } from "@/features/furniture/visualization/auto-fit";
import { useViewer } from "@/features/furniture/visualization/viewer-store";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import type { Box3 } from "@/features/rooms/three/camera";
import type { RoomDocument } from "@/features/rooms/types";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

function room(): RoomDocument {
  let w = 0;
  return {
    id: ROOM,
    projectId: PROJECT,
    name: "Kuzhina",
    roomType: "kitchen",
    ceilingHeightMm: 2600,
    walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`),
    openings: [],
    obstacles: [],
  };
}

const editor = () => useLayoutEditor.getState();
const layout = (cabinets: LayoutDocument["cabinets"] = []): LayoutDocument => ({ projectId: PROJECT, roomId: ROOM, cabinets, countertops: [] });

beforeEach(() => {
  editor().load(room(), { cabinets: [], countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
});

// ---------------------------------------------------------------- library
describe("library filtering", () => {
  const items = [
    { name: "Kutia bazë", group: "base" as const },
    { name: "Kutia e sirtarëve me 3 kapakë", group: "base" as const },
    { name: "Kendi 120 cm", group: "corner" as const },
    { name: "Kuti lart 60 cm", group: "wall" as const },
    { name: "Kutia e frigoriferit", group: "tall" as const },
  ];

  it("searches by name, ignoring case and diacritics, every word in any order", () => {
    expect(filterLibrary(items, { query: "KUTIA BAZE", group: "all" }).map((i) => i.name)).toEqual(["Kutia bazë"]);
    expect(filterLibrary(items, { query: "kapake sirtare", group: "all" }).map((i) => i.name)).toEqual(["Kutia e sirtarëve me 3 kapakë"]);
    expect(filterLibrary(items, { query: "  ", group: "all" })).toHaveLength(items.length);
    expect(filterLibrary(items, { query: "divan", group: "all" })).toEqual([]);
    expect(matchesSearch("Çelës", "celes")).toBe(true);
  });

  it("filters by group and combines group with search", () => {
    expect(filterLibrary(items, { query: "", group: "base" }).map((i) => i.name)).toEqual(["Kutia bazë", "Kutia e sirtarëve me 3 kapakë"]);
    expect(filterLibrary(items, { query: "kutia", group: "tall" }).map((i) => i.name)).toEqual(["Kutia e frigoriferit"]);
    expect(filterLibrary(items, { query: "kendi", group: "base" })).toEqual([]);
  });

  it("chips are 'Të gjitha' plus the workshop groups in their order", () => {
    expect(LIBRARY_GROUP_CHIPS.map((c) => c.id)).toEqual(["all", ...WORKSHOP_PRESET_GROUPS.map((g) => g.id)]);
    expect(LIBRARY_GROUP_CHIPS.map((c) => c.label)).toEqual(["Të gjitha", "Poshtë", "Kënde", "Mesit", "Lart", "Të larta"]);
  });

  it("every workshop preset is reachable through its chip", () => {
    for (const p of WORKSHOP_PRESETS) expect(filterLibrary(WORKSHOP_PRESETS, { query: p.name, group: p.group })).toContain(p);
  });

  it("puts generic engine types into the same groups", () => {
    expect(groupOfConfig({ type: "base_corner" })).toBe("corner");
    expect(groupOfConfig({ type: "wall_corner" })).toBe("corner");
    expect(groupOfConfig({ type: "base_drawer" })).toBe("base");
    expect(groupOfConfig({ type: "wall_lift_up" })).toBe("wall");
    expect(groupOfConfig({ type: "tall_pantry" })).toBe("tall");
  });

  it("labels sizes in centimetres", () => {
    expect(sizeInCm({ width: 600, height: 880, depth: 560 })).toBe("60 × 88 × 56 cm");
    expect(sizeInCm({ width: 455, height: 720, depth: 318 })).toBe("45,5 × 72 × 31,8 cm");
  });

  it("recognises the preset a placed cabinet came from by its name (longest name wins)", () => {
    expect(presetForCabinetName("Kutia bazë 2")?.id).toBe("kutia-baze");
    expect(presetForCabinetName("Kuti lart 120 cm 1")?.id).toBe("kuti-lart-120");
    expect(presetForCabinetName("Kutia e sirtarëve me 3 kapakë 2")?.id).toBe("kutia-fiokeve-3");
    expect(presetForCabinetName("Kutia e fiokëve me 3 kapakë 2")?.id).toBe("kutia-fiokeve-3");
    expect(presetForCabinetName("Base, single door 1")).toBeNull();
  });

  it("offers the common widths the category allows, plus an unusual current width", () => {
    const base = createDefaultConfig("base_single_door", "x");
    expect(widthOptions({ ...base, width: 600 })).toEqual([300, 400, 450, 500, 600, 800, 900, 1000, 1200]);
    expect(widthOptions({ ...base, width: 550 })).toContain(550);
  });
});

// ---------------------------------------------------------------- auto-fit
describe("camera auto-fit", () => {
  it("fits on load and when the first cabinet is added, never on later edits", () => {
    expect(shouldAutoFit(null, 0)).toBe(true);
    expect(shouldAutoFit(null, 7)).toBe(true);
    expect(shouldAutoFit(0, 1)).toBe(true);
    expect(shouldAutoFit(1, 2)).toBe(false);
    expect(shouldAutoFit(7, 7)).toBe(false);
    expect(shouldAutoFit(1, 0)).toBe(false);
    expect(shouldAutoFit(0, 0)).toBe(false);
  });

  const roomBox: Box3 = { min: [0, 0, 0], max: [4, 2.6, 3] };

  it("frames the room alone when there are no cabinets", () => {
    expect(contentBox(roomBox, layout())).toEqual(roomBox);
    expect(contentBox(roomBox, null)).toEqual(roomBox);
  });

  it("grows to include cabinets standing outside the room", () => {
    const outside = newCabinet("tall_pantry", uuid(), "Jashtë", { xMm: 5000, yMm: -1000 });
    const box = contentBox(roomBox, layout([outside]));
    expect(box.min[2]).toBeCloseTo(-1);
    expect(box.max[0]).toBeGreaterThan(5);
    expect(box.max[1]).toBeGreaterThanOrEqual(2.6);
  });

  it("never returns a non-finite box", () => {
    const broken = newCabinet("base_drawer", uuid(), "NaN", { xMm: Number.NaN, yMm: 0 });
    expect(contentBox(roomBox, layout([broken]))).toEqual(roomBox);
  });

  it("the editor opens in the plan (top) view", () => {
    useViewer.getState().load(`room-${uuid()}`);
    expect(useViewer.getState()).toMatchObject({ mode: "design", projection: "orthographic", orthoView: "top" });
  });
});

// ---------------------------------------------------------------- countertops
describe("automatic countertops", () => {
  it("adds a countertop when a base cabinet is added, in the same undo step", () => {
    expect(editor().addAuto({ type: "base_drawer" })).toBe(true);
    const doc = editor().doc!;
    expect(doc.countertops).toHaveLength(1);
    expect(doc.countertops[0].cabinetIds).toEqual([doc.cabinets[0].id]);
    editor().undo();
    expect(editor().doc!.cabinets).toHaveLength(0);
    expect(editor().doc!.countertops).toHaveLength(0);
  });

  it("extends the countertop for touching base cabinets and keeps its settings", () => {
    editor().addAuto({ type: "base_drawer" });
    const first = editor().doc!.countertops[0];
    editor().editCountertop(first.id, (t) => ({ ...t, thicknessMm: 20 }));
    editor().addAuto({ type: "base_drawer" });
    const tops = editor().doc!.countertops;
    expect(tops).toHaveLength(1);
    expect(tops[0].id).toBe(first.id);
    expect(tops[0].thicknessMm).toBe(20);
    expect(tops[0].cabinetIds).toHaveLength(2);
    expect(tops[0].lengthMm).toBeGreaterThan(first.lengthMm);
  });

  it("follows a dragged base cabinet when the move is committed", () => {
    editor().addAuto({ type: "base_drawer" });
    const cabinet = editor().doc!.cabinets[0];
    const before = editor().doc!.countertops[0];
    editor().beginDrag(cabinet.id, { x: cabinet.placement.xMm + 300, y: cabinet.placement.yMm + 280 });
    editor().dragTo({ x: cabinet.placement.xMm + 1300, y: cabinet.placement.yMm + 280 });
    editor().endDrag();
    const moved = editor().doc!.cabinets[0];
    expect(moved.placement.xMm).not.toBe(cabinet.placement.xMm);
    const after = editor().doc!.countertops[0];
    expect(after.id).toBe(before.id);
    expect(after.placement.xMm).not.toBe(before.placement.xMm);
    editor().undo();
    expect(editor().doc!.countertops[0].placement).toEqual(before.placement);
  });

  it("leaves countertops alone when only wall cabinets or countertops change", () => {
    editor().addAuto({ type: "base_drawer" });
    const tops = editor().doc!.countertops;
    editor().addAuto({ type: "wall_single_door" });
    expect(editor().doc!.countertops).toBe(tops);
  });

  it("removes the countertop with its last base cabinet", () => {
    editor().addAuto({ type: "base_drawer" });
    editor().deleteSelected();
    expect(editor().doc!.countertops).toEqual([]);
  });

  it("returns the same layout when the base cabinets did not change", () => {
    const a = newCabinet("base_drawer", uuid(), "A", { xMm: 0, yMm: 0 });
    const before = layout([a]);
    const renamed = { ...before, cabinets: [{ ...a, name: "B" }] };
    expect(baseCabinetSignature(before)).toBe(baseCabinetSignature(renamed));
    expect(withAutoCountertops(before, renamed, uuid)).toBe(renamed);
  });

  it("manual regeneration stays available", () => {
    editor().addAuto({ type: "base_drawer" });
    editor().regenerateCountertops();
    expect(editor().notice).toMatch(/tashmë përputhen/);
  });
});

// ---------------------------------------------------------------- one-click fix and hint
describe("placement hint and fixes", () => {
  it("names the wall the cabinet stands against and the gap", () => {
    editor().addAuto({ type: "base_drawer" });
    const ctx = roomContext(room());
    const cabinet = editor().doc!.cabinets[0];
    const gap = nearestWallGap(ctx, cabinet);
    expect(gap?.gapMm).toBe(0);
    expect(placementHintText(ctx, cabinet, (id) => (id === gap?.wallId ? "C" : "?"), false)).toBe("Ngjitet te muri C · 0 mm");
    expect(placementHintText(ctx, cabinet, () => "C", true)).toBe("Nuk mund të vendoset këtu");
  });

  it("says nothing about walls far away", () => {
    const middle = newCabinet("base_drawer", uuid(), "Ishull", { xMm: 1500, yMm: 1200 });
    expect(placementHintText(roomContext(room()), middle, () => "A", false)).toBe("Pozicion i lirë");
  });

  it("moves a cabinet with a problem to a free spot", () => {
    const a = newCabinet("base_drawer", uuid(), "A", { xMm: 1500, yMm: 1200 });
    const overlapping = { ...newCabinet("base_drawer", uuid(), "B", { xMm: 1600, yMm: 1200 }), allowOverlap: false };
    editor().load(room(), { cabinets: [a, overlapping].map((cabinet) => ({ cabinet, updatedAt: "2026-12-17T10:00:00Z" })), countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
    expect(editor().moveToFreeSpot(overlapping.id)).toBe(true);
    const moved = editor().doc!.cabinets.find((c) => c.id === overlapping.id)!;
    expect(moved.placement).not.toEqual(overlapping.placement);
  });
});

describe("material selection in the layout store", () => {
  it("Ctrl picks, material applied as one undo step, plain click resets the picks, Esc clears", () => {
    expect(editor().addAuto({ type: "base_double_door" })).toBe(true);
    const id = editor().doc!.cabinets[0]!.id;
    editor().select(null);
    editor().pickForMaterial({ kind: "part", id, part: "front" }, true);
    expect(editor().materialSelection).toEqual([{ kind: "part", id, part: "front" }]);
    expect(editor().selection).toEqual({ kind: "cabinet", id });

    const { applied } = editor().applyMaterialToSelection("preview:walnut");
    expect(applied).toBe(1);
    expect(editor().doc!.cabinets[0]!.config.materials.front).toBe("preview:walnut");
    editor().undo();
    expect(editor().doc!.cabinets[0]!.config.materials.front).toBeNull();
    editor().redo();
    expect(editor().doc!.cabinets[0]!.config.materials.front).toBe("preview:walnut");

    // Plain click on the already-selected cabinet: the leftover part pick becomes the whole cabinet.
    editor().select({ kind: "cabinet", id });
    expect(editor().materialSelection).toEqual([{ kind: "cabinet", id }]);
    editor().clearMaterialSelection();
    expect(editor().materialSelection).toEqual([]);
    expect(editor().selection).toBeNull();
  });

  it("room defaults are undoable and only sent when changed", () => {
    expect(buildSavePayload(editor())!.materialDefaultsChanged).toBe(false);
    editor().setRoomMaterial("body", "preview:walnut");
    expect(editor().doc!.materialDefaults).toEqual({ body: "preview:walnut" });
    expect(buildSavePayload(editor())).toMatchObject({ materialDefaults: { body: "preview:walnut" }, materialDefaultsChanged: true });
    editor().undo();
    expect(editor().doc!.materialDefaults).toEqual({});
    expect(buildSavePayload(editor())!.materialDefaultsChanged).toBe(false);
  });
});
