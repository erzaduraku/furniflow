import { describe, expect, it } from "vitest";

import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing } from "@/engines/manufacturing/calculations/generate";
import type { ManufacturingMaterial } from "@/engines/manufacturing/types";
import { PREVIEW_MATERIALS } from "@/features/furniture/preview-materials";
import { workshopBlockers } from "@/features/kitchen/blockers";
import { includedLines } from "@/features/quotations/manual";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { templateById } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const row = (id: string, category: string, thicknessMm: number, sheet: [number, number] | null): ManufacturingMaterial => ({
  id,
  name: id,
  productCode: null,
  category: category as ManufacturingMaterial["category"],
  thicknessMm,
  sheet: sheet ? { length: sheet[0], width: sheet[1] } : null,
  hasGrain: false,
  wastePct: null,
  source: "database",
});

// What a new firm gets from the migrations (workshop_materials + starter_catalog). No hardware is copied.
const BOARD: [number, number] = [2800, 2070];
const STARTER: ManufacturingMaterial[] = [
  ...["preview:white", "preview:light-grey", "preview:anthracite", "preview:oak", "preview:walnut"].map((id) => row(id, "melamine", 18, BOARD)),
  row("preview:sage", "mdf", 18, BOARD),
  row("punetoria:iverica-bardhe", "melamine", 18, BOARD),
  row("punetoria:iverica-gri", "melamine", 18, BOARD),
  row("punetoria:mediapan", "mdf", 18, BOARD),
  row("punetoria:lesonit", "hdf", 3, [2440, 1220]),
  row("punetoria:gola", "other", null as unknown as number, null),
  row("punetoria:kant-abs-1", "edge_banding", 1, null),
  ...["marvel", "black", "white", "beton"].map((name) => row(`punetoria:evora-${name}`, "worktop", 12, null)),
];

describe("the starter catalog of a new firm", () => {
  // Today's state. The list becomes empty once drawer, worktop and hardware defaults are decided.
  it("names what blocks a ready-made L kitchen in a few groups", () => {
    const fit = fitTemplateToRoom(templateById("l-arra-bardhe")!, kitchenRoom(3200, 2450), { makeId: idFactory() });
    if (!fit.ok) throw new Error(fit.reason);
    const { layout } = fit;

    const known = new Set(STARTER.map((m) => m.id));
    const preview = PREVIEW_MATERIALS.filter((p) => !known.has(p.id)).map((p) => ({ ...row(p.id, "other", 18, null), name: p.name, source: "preview" as const }));
    const input = {
      project: { id: "p", name: "Kuzhina", code: null, version: 1 },
      cabinets: layout.cabinets.map((c) => ({ instanceId: c.id, name: c.name, config: c.config, engineVersion: 1, roomMaterials: layout.materialDefaults ?? {} })),
      countertops: layout.countertops.map((t) => ({ id: t.id, name: t.name, lengthMm: t.lengthMm, depthMm: t.depthMm, thicknessMm: t.thicknessMm, overhang: t.overhang, materialId: t.materialId, roomMaterials: layout.materialDefaults ?? {} })),
      catalog: { materials: [...STARTER, ...preview], hardware: [] },
      settings: DEFAULT_MANUFACTURING_SETTINGS,
    };
    const result = generateManufacturing(input);

    expect(result.status).toBe("blocked");
    expect(workshopBlockers(result.issues, STARTER).map((b) => [b.fix, b.text])).toEqual([
      ["hardware", "Mungojnë hekurishtet: mentesha, shina, këmbë."],
      ["list", "Trashësia e pjesëve nuk përputhet me materialin: punetoria:iverica-bardhe, punetoria:lesonit, punetoria:evora-marvel."],
      ["list", "Mungon përmasa e pllakës: punetoria:evora-marvel."],
    ]);
    // The offer still says what the kitchen is made of; hardware nobody chose is left out, not invented.
    const included = includedLines(result, input);
    expect(included[0]).toMatch(/^Kabinete: /);
    expect(included.join(" ")).not.toMatch(/not selected|Mentesha|Shinat/);
  });
});
