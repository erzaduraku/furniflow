import { describe, expect, it } from "vitest";

import { WORKSHOP_MATERIALS } from "@/engines/cabinet";
import { byKindAndName, isEdging, isMaterialReady, materialKind, readMaterialRows, standardSchema } from "@/features/settings/materials";
import { formatBytes, FREE_PLAN_LIMITS, spaceMeter } from "@/features/settings/space";
import { workshopStandardRows } from "@/features/settings/standard";

describe("space meter", () => {
  it("warns from 80 % of the limit", () => {
    expect(spaceMeter(79, 100)).toEqual({ percent: 79, warn: false });
    expect(spaceMeter(80, 100)).toEqual({ percent: 80, warn: true });
    expect(spaceMeter(130, 100)).toEqual({ percent: 130, warn: true });
    expect(spaceMeter(0, FREE_PLAN_LIMITS.databaseBytes)).toEqual({ percent: 0, warn: false });
  });

  it("formats sizes", () => {
    expect(formatBytes(FREE_PLAN_LIMITS.databaseBytes)).toBe("500 MB");
    expect(formatBytes(FREE_PLAN_LIMITS.storageBytes)).toBe("1 GB");
    expect(formatBytes(512 * 1024)).toBe("512 KB");
  });
});

describe("workshop standard", () => {
  it("names the body board and lists the four parts in order", () => {
    const rows = workshopStandardRows((id) => (id === WORKSHOP_MATERIALS.body ? "Iverica e bardhë" : null));
    expect(rows.map((r) => r.label)).toEqual(["Trupi", "Frontet", "Banaku", "Bazamenti"]);
    expect(rows[0].value).toBe("Iverica e bardhë");
  });

  it("shows a dash when the board is not in the catalog", () => {
    expect(workshopStandardRows(() => null)[0].value).toBe("—");
  });
});

describe("materials table", () => {
  const material = (name: string, category: string) => ({ name, category });

  it("orders boards, back, worktops, edging, profiles and the rest, by name inside a group", () => {
    const list = [
      material("Evora Marvel", "worktop"), material("Silikon", "other"), material("Profil gola", "other"), material("Kant ABS 1 mm", "edge_banding"), material("Mediapan 18 mm", "mdf"),
      material("Lesonit 3 mm", "hdf"), material("Evora Arra", "worktop"), material("Iverica gri 18 mm", "melamine"), material("Iverica e bardhë 18 mm", "melamine"),
    ].sort(byKindAndName);
    expect(list.map((m) => m.name)).toEqual(["Iverica e bardhë 18 mm", "Iverica gri 18 mm", "Mediapan 18 mm", "Lesonit 3 mm", "Evora Arra", "Evora Marvel", "Kant ABS 1 mm", "Profil gola", "Silikon"]);
    expect(list.map(materialKind)).toEqual(["board", "board", "board", "back", "worktop", "worktop", "edging", "profile", "other"]);
  });

  it("takes only edging with a thickness a cabinet accepts, and legs a kitchen can stand on", () => {
    expect([1, 3, 0, null, 4].map((thicknessMm) => isEdging({ category: "edge_banding", thicknessMm }))).toEqual([true, true, false, false, false]);
    expect(isEdging({ category: "melamine", thicknessMm: 1 })).toBe(false);
    expect([59, 60, 180, 181, 100.5].map((legHeightMm) => standardSchema.safeParse({ edgeBandingId: "x", legHeightMm }).success)).toEqual([false, true, true, false, false]);
  });
});

describe("material import", () => {
  const rows = [
    ["Emri", "Lloji", "Madhësia", "Trashësia"],
    ["Iverica e bardhë 18 mm", "Pllakë", "2800 × 2070", "18 mm"],
    ["Lesonit 3 mm", "Shpinë", "2440 x 1220", 3],
    ["Evora Marvel", "Banaku", "—", "38"],
    ["Mediapan 18", "Pllakë", "e madhe", 18],
    ["Iverica gri", "Pllakë", "2800 × 2070", 18],
  ];

  it("reads names, sizes and types, keeps existing materials and reports unreadable rows", () => {
    const read = readMaterialRows(rows, ["iverica gri"])!;
    expect(read.materials.map((m) => [m.name, m.category, m.lengthMm, m.widthMm, m.thicknessMm])).toEqual([
      ["Iverica e bardhë 18 mm", "melamine", 2800, 2070, 18],
      ["Lesonit 3 mm", "hdf", 2440, 1220, 3],
      ["Evora Marvel", "worktop", null, null, 38],
    ]);
    expect(read.known).toBe(1);
    expect(read.errors.map((e) => e.row)).toEqual([5]);
    // A worktop without a slab size blocks production, so it is not ready.
    expect(read.materials.map(isMaterialReady)).toEqual([true, true, false]);
    expect(isMaterialReady({ category: "melamine", lengthMm: null, thicknessMm: 18 })).toBe(false);
    expect(readMaterialRows([["Kodi"]], [])).toBeNull();
  });

  it("keeps the grain direction of wood decors", () => {
    const read = readMaterialRows([["Emri"], ["Dekor lisi natyral 18 mm"], ["Melaminë gri 18 mm"]], [])!;
    expect(read.materials.map((m) => m.hasGrain)).toEqual([true, false]);
  });
});
