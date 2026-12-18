import { describe, expect, it } from "vitest";

import { PREVIEW_CATALOG, searchMaterials } from "@/features/furniture/materials/catalog";

import { WORKSHOP_PRESETS, WORKSHOP_PRESET_GROUPS, cabinetConfigSchema, createPresetConfig, generateCabinet, getProfile, WORKSHOP_PROFILE_ID } from "@/engines/cabinet";

function build(presetId: string) {
  const config = createPresetConfig(presetId, "c1");
  if (!config) throw new Error(`Unknown preset ${presetId}`);
  const result = generateCabinet(config);
  if (!result.ok) throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
  return { config, cabinet: result.cabinet };
}

const part = (cabinet: ReturnType<typeof build>["cabinet"], key: string) => {
  const p = cabinet.parts.find((x) => x.key === key);
  if (!p) throw new Error(`No part ${key}`);
  return p;
};

describe("workshop presets", () => {
  it("have unique ids and known groups", () => {
    const ids = WORKSHOP_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(WORKSHOP_PRESET_GROUPS.map((g) => g.id));
    for (const p of WORKSHOP_PRESETS) expect(groups.has(p.group)).toBe(true);
  });

  it("returns null for an unknown preset", () => {
    expect(createPresetConfig("nope", "c1")).toBeNull();
  });

  for (const preset of WORKSHOP_PRESETS) {
    it(`${preset.id} is a valid configuration that generates without errors`, () => {
      const { config, cabinet } = build(preset.id);
      expect(cabinetConfigSchema.safeParse(config).success).toBe(true);
      expect(config.profileId).toBe(WORKSHOP_PROFILE_ID);
      expect(cabinet.dimensions.external.width).toBe(preset.width);
      expect(cabinet.dimensions.external.height).toBe(preset.height);
      expect(cabinet.parts.length).toBeGreaterThan(0);
    });
  }
});

describe("workshop construction (from the SketchUp formulas)", () => {
  it("Kendi 120: rails = width − 3.6 cm, back = width − 2.2 cm, 3 mm back, plinth", () => {
    const { config, cabinet } = build("kendi-120");
    expect(part(cabinet, "rail-front").length).toBe(1200 - 36);
    expect(part(cabinet, "rail-back").length).toBe(1200 - 36);
    expect(part(cabinet, "rail-front").width).toBe(100);
    expect(part(cabinet, "back").width).toBe(1200 - 22);
    expect(part(cabinet, "back").thickness).toBe(3);
    expect(cabinet.parts.some((p) => p.key === "top")).toBe(false);
    expect(config.base).toEqual({ type: "plinth", height: 100 });
    expect(config.blindCorner?.width).toBe(600);
  });

  it("every base preset uses rails instead of a top panel; wall and tall units keep the top", () => {
    for (const p of WORKSHOP_PRESETS) {
      const { cabinet } = build(p.id);
      const hasTop = cabinet.parts.some((x) => x.key === "top");
      expect(hasTop, p.id).toBe(p.type.startsWith("base_") ? false : true);
    }
  });

  it("kutia bazë: one 597 mm door (width − 0.3 cm), gola, 100 mm legs 35 mm in from the sides", () => {
    const { config, cabinet } = build("kutia-baze");
    const doors = cabinet.parts.filter((p) => p.type === "door");
    expect(doors).toHaveLength(1);
    expect(doors[0].width).toBe(597);
    expect(config.handle.type).toBe("edge-profile");
    const legs = cabinet.parts.filter((p) => p.type === "leg");
    expect(legs).toHaveLength(4);
    expect(Math.min(...legs.map((l) => l.position.x))).toBe(35);
    expect(cabinet.dimensions.external.height).toBe(880);
  });

  it("drawer presets have 3 and 2 fronts", () => {
    expect(build("kutia-fiokeve-3").cabinet.parts.filter((p) => p.type === "drawer_front")).toHaveLength(3);
    expect(build("kutia-fiokeve-2").cabinet.parts.filter((p) => p.type === "drawer_front")).toHaveLength(2);
  });

  it("presets resize like the dynamic components: rails follow the new width", () => {
    const config = createPresetConfig("kendi-120", "c1")!;
    const result = generateCabinet({ ...config, width: 1100 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.cabinet.parts.find((p) => p.key === "rail-front")?.length).toBe(1100 - 36);
  });

  it("the workshop profile is registered and the standard profile is unchanged", () => {
    expect(getProfile(WORKSHOP_PROFILE_ID)?.baseTopRails).toBe(true);
    expect(getProfile("standard-grooved")?.baseTopRails).toBe(false);
  });
});

describe("workshop materials", () => {
  it("presets store no materials, their parts resolve to the workshop boards, and those boards are in the catalog", () => {
    const config = createPresetConfig("kutia-baze", "c1")!;
    expect(config.materials.body).toBeNull();
    expect(config.materials.back).toBeNull();
    const result = generateCabinet(config);
    if (!result.ok) throw new Error("invalid preset");
    const slotMaterial = (slot: string) => result.cabinet.parts.find((p) => p.materialSlot === slot)?.materialId;
    expect(slotMaterial("body")).toBe("punetoria:iverica-bardhe");
    expect(slotMaterial("back")).toBe("punetoria:lesonit");
    const ids = new Set(PREVIEW_CATALOG.materials.map((m) => m.id));
    for (const id of ["punetoria:iverica-bardhe", "punetoria:lesonit"]) expect(ids.has(id)).toBe(true);
  });

  it("the 31 Evora worktop ceramics come with their texture images", () => {
    const evora = searchMaterials(PREVIEW_CATALOG, "Evora", null);
    expect(evora).toHaveLength(31);
    for (const m of evora) expect(m.textureUrl).toMatch(/^\/materials\/evora\/[a-z0-9-]+\.jpg$/);
  });
});
