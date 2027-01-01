import { describe, expect, it } from "vitest";

import { CABINET_TYPES, createDefaultConfig, createPresetConfig, generateCabinet, WORKSHOP_PRESETS } from "@/engines/cabinet";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { readHardwareRules } from "@/lib/hardware/rules";
import { editKitchen } from "@/lib/kitchen/edit";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { LEG_RANGE_MM } from "@/lib/kitchen/leg-limits";
import { withNewCabinetDefaults, type NewCabinetDefaults } from "@/lib/kitchen/new-cabinets";
import { kitchenRuns } from "@/lib/kitchen/units";
import { unitRect, wallView } from "@/lib/kitchen/wall-view";
import { KITCHEN_TEMPLATES } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const firm = (legHeightMm: number): NewCabinetDefaults => ({ legHeightMm, edgeBanding: { materialId: "firm:abs-2", thicknessMm: 2 } });
const rules = (newCabinets?: NewCabinetDefaults) => ({ ...DEFAULT_FILLER_RULES, newCabinets });
const room = kitchenRoom(5200, 4200);
const template = KITCHEN_TEMPLATES.find((t) => t.shape === "l")!;

function kitchen(newCabinets?: NewCabinetDefaults): LayoutDocument {
  const fit = fitTemplateToRoom(template, room, { makeId: idFactory(), fillers: rules(newCabinets) });
  if (!fit.ok) throw new Error(fit.reason);
  return fit.layout;
}

describe("stored defaults", () => {
  it("reads what the database function returns and ignores the rest", () => {
    const stored = { legHeightMm: 120, edgeBanding: { materialId: "a", thicknessMm: 2 } };
    expect(readHardwareRules({ newCabinets: stored }).newCabinets).toEqual(stored);
    expect(readHardwareRules({ newCabinets: { legHeightMm: 120, edgeBanding: null } }).newCabinets).toEqual({ legHeightMm: 120, edgeBanding: null });
    for (const value of [null, {}, { newCabinets: { legHeightMm: 10, edgeBanding: null } }]) expect(readHardwareRules(value)).not.toHaveProperty("newCabinets");
  });
});

describe("a ready-made kitchen", () => {
  it("is the same as before without a standard, and with the standard everyone starts with", () => {
    const before = fitTemplateToRoom(template, room, { makeId: idFactory() });
    expect(before.ok && before.layout).toEqual(kitchen());
    expect(kitchen({ legHeightMm: 100, edgeBanding: null })).toEqual(kitchen());
  });

  it.each([LEG_RANGE_MM.min, 120, LEG_RANGE_MM.max])("stands on legs of %i mm with the firm's edging", (legs) => {
    const layout = kitchen(firm(legs));
    expect(validateLayout(roomContext(room), layout)).toEqual([]);
    for (const { config } of layout.cabinets) {
      expect(generateCabinet(config).ok).toBe(true);
      expect([config.materials.edgeBanding, config.edgeBanding.thickness]).toEqual(["firm:abs-2", 2]);
      if (config.base.type !== "none") expect(config.base.height).toBe(legs);
      if (categoryOf(config) === "base") expect(config.height).toBe(780 + legs);
    }
    const tall = (l: LayoutDocument) => l.cabinets.filter((c) => categoryOf(c.config) === "tall").map((c) => c.config.height);
    expect(tall(layout)).toEqual(tall(kitchen()));
  });
});

describe("a low room", () => {
  it.each([2150, 2200, 2250])("with a ceiling of %i mm takes the same kitchens on long legs as on the usual ones", (ceilingHeightMm) => {
    const low = { ...room, ceilingHeightMm };
    const fits = (legs: number) => KITCHEN_TEMPLATES.map((t) => fitTemplateToRoom(t, low, { makeId: idFactory(), fillers: rules(firm(legs)) }).ok);
    expect(fits(100)).toContain(true);
    expect(fits(LEG_RANGE_MM.max)).toEqual(fits(100));
  }, 30_000);
});

describe("the wall drawing", () => {
  it.each([LEG_RANGE_MM.min, LEG_RANGE_MM.max])("draws the dishwasher as high as its row on legs of %i mm", (legs) => {
    const layouts = KITCHEN_TEMPLATES.flatMap((t) => {
      const fit = fitTemplateToRoom(t, room, { makeId: idFactory(), fillers: rules(firm(legs)) });
      return fit.ok ? [fit.layout] : [];
    });
    const ctx = roomContext(room);
    const tops = layouts.flatMap((l) => kitchenRuns(ctx, l).flatMap((r) => wallView(ctx, l, [r], r.frame).units.filter((u) => u.unit.kind === "dishwasher").map((u) => unitRect(u).top)));
    expect(tops.length).toBeGreaterThan(0);
    expect(new Set(tops)).toEqual(new Set([780 + legs]));
  });
});

describe("a saved kitchen", () => {
  const saved = kitchen();
  const ctx = roomContext(room);
  const run = kitchenRuns(ctx, saved).find((r) => r.level === "base" && r.units.some((u) => u.kind === "door" || u.kind === "drawer"))!;
  const unit = run.units.find((u) => u.kind === "door" || u.kind === "drawer")!;

  it.each([80, 120])("keeps its cabinets when the firm changes to %i mm; what is added is as high as its row", (legs) => {
    const without = editKitchen(ctx, saved, { type: "remove", id: unit.id }, idFactory(), rules(firm(legs)))!.layout;
    const known = new Set(saved.cabinets.map((c) => c.id));
    const added = editKitchen(ctx, without, { type: "insert", runKey: run.key, s: unit.s, widthMm: unit.widthMm, kind: "door" }, () => crypto.randomUUID(), rules(firm(legs)))!;
    const fresh = added.layout.cabinets.find((c) => c.id === added.selectId)!;
    expect([fresh.config.height, fresh.config.base.height, fresh.config.edgeBanding.thickness]).toEqual([880, 100, 2]);
    for (const c of added.layout.cabinets.filter((x) => known.has(x.id) && !x.config.filler)) {
      const old = saved.cabinets.find((x) => x.id === c.id)!.config;
      expect([c.config.height, c.config.base, c.config.edgeBanding, c.config.materials.edgeBanding]).toEqual([old.height, old.base, old.edgeBanding, old.materials.edgeBanding]);
    }
  });

  it("keeps the edging of a cabinet that becomes another kind", () => {
    const own = kitchen(firm(120));
    const id = own.cabinets.find((c) => c.config.type === "base_drawer" || c.config.type === "base_single_door" || c.config.type === "base_double_door")!.id;
    const changed = editKitchen(ctx, own, { type: "kind", id, kind: "open" }, idFactory())!.layout.cabinets.find((c) => c.id === id)!.config;
    expect([changed.type, changed.height, changed.edgeBanding.thickness, changed.materials.edgeBanding]).toEqual(["base_open_shelf", 900, 2, "firm:abs-2"]);
  });
});

describe("a cabinet from the library", () => {
  it("stands on the legs of the kitchen that is there, and on the firm's in an empty room", () => {
    const store = useLayoutEditor.getState;
    const placed = (layout: LayoutDocument | null, presetId = "kutia-baze") => {
      store().load(room, { cabinets: [], countertops: [], objects: [], materialDefaults: {}, unplaced: [] } as never, true, room.projectId, PREVIEW_CATALOG, { fillers: rules(firm(150)) });
      if (layout) store().apply(() => layout);
      store().startPlacing({ presetId });
      const { height, base, edgeBanding } = store().placing!.cabinet.config;
      return [height, base.height, edgeBanding.thickness];
    };
    expect(placed(null)).toEqual([930, 150, 2]);
    expect(placed(kitchen())).toEqual([880, 100, 2]);
    expect(placed(null, "kutia-furres").slice(1)).toEqual([150, 2]);
    expect(placed(kitchen(), "kutia-furres").slice(1)).toEqual([100, 2]);
  });

  it.each([LEG_RANGE_MM.min, LEG_RANGE_MM.max])("can be built on legs of %i mm", (legs) => {
    for (const preset of WORKSHOP_PRESETS) {
      const before = createPresetConfig(preset.id, "p")!;
      const after = withNewCabinetDefaults(before, firm(legs));
      expect(generateCabinet(after).ok, preset.id).toBe(true);
      expect(after.height - before.height, preset.id).toBe(before.base.type !== "none" && categoryOf(before) === "base" ? legs - 100 : 0);
    }
  });

  it("leaves the plinth of the generic types and changes nothing without a standard", () => {
    for (const { id } of CABINET_TYPES) {
      const before = createDefaultConfig(id, "g");
      expect(withNewCabinetDefaults(before, undefined)).toBe(before);
      expect(withNewCabinetDefaults(before, firm(120)).base).toEqual(before.base);
    }
  });
});
