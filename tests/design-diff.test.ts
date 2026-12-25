import { describe, expect, it } from "vitest";

import { diffDesignVersions, type DesignSnapshot, type PricedDesign } from "@/features/changes/diff";

const config = (over: Record<string, unknown> = {}) => ({
  id: "c",
  type: "base_single_door",
  width: 600,
  height: 820,
  depth: 560,
  sections: [{ front: "doors", doorCount: 1, drawerCount: 0 }],
  handle: { type: "none", length: 160 },
  materials: { front: "white" },
  ...over,
});

const cabinet = (id: string, over: Record<string, unknown> = {}, cfg: Record<string, unknown> = {}) => ({
  id,
  name: `Kutia ${id}`,
  room_id: "r",
  width_mm: 600,
  height_mm: 820,
  depth_mm: 560,
  position_x_mm: 0,
  config: config(cfg),
  ...over,
});

const worktop = (length: number) => ({ id: "t", material_id: "marvel", length_mm: length, depth_mm: 600 });

const snapshot = (furniture: ReturnType<typeof cabinet>[], countertops = [worktop(4000)]): DesignSnapshot => ({
  rooms: [{ room: { id: "r" }, walls: [], openings: [], obstacles: [], furniture, countertops }],
});

/** 100 per cabinet, +5 per bar handle, +30 per drawer, 10 per metre of worktop. */
const price = (design: PricedDesign) => {
  let total = 0;
  for (const c of design.cabinets) {
    const cfg = c.config as ReturnType<typeof config>;
    total += 100 + (cfg.handle.type === "bar" ? 5 : 0) + cfg.sections.reduce((s, x) => s + x.drawerCount * 30, 0);
  }
  for (const t of design.countertops) total += Number(t.length_mm) / 100;
  return total.toFixed(2);
};

describe("diffDesignVersions", () => {
  it("reports nothing for identical designs, whatever the key order", () => {
    const a = snapshot([cabinet("1")]);
    const b = snapshot([cabinet("1", {}, { materials: { front: "white" } })]);
    expect(diffDesignVersions(a, b, { price })).toMatchObject({ changes: [], delta: "0.00" });
  });

  it("types the changes, groups equal handle changes and adds the deltas up to the total difference", () => {
    const handle = { handle: { type: "bar", length: 160 } };
    const a = snapshot([cabinet("1"), cabinet("2"), cabinet("3")]);
    const b = snapshot(
      [
        cabinet("1", {}, handle),
        cabinet("2", {}, { ...handle, sections: [{ front: "drawers", doorCount: 0, drawerCount: 3 }] }),
        cabinet("4"),
      ],
      [worktop(4200)],
    );
    const diff = diffDesignVersions(a, b, { price });
    expect(diff.changes.map((c) => c.kind).sort()).toEqual(["added", "hardware", "layout", "removed", "worktop"]);
    expect(diff.changes.find((c) => c.kind === "hardware")).toMatchObject({ part: "Dorezat", before: "Pa doreza", after: "Shufër 160 mm × 2", delta: "10.00" });
    expect(diff.changes.find((c) => c.kind === "layout")).toMatchObject({ before: "Derë", after: "3 sirtarë", delta: "90.00" });
    expect(diff.changes.reduce((s, c) => s + Number(c.delta), 0)).toBeCloseTo(Number(diff.totalAfter) - Number(diff.totalBefore), 2);
    expect(diff.totalAfter).toBe(price({ cabinets: b.rooms[0].furniture.map((f) => ({ ...f, roomMaterials: null })), countertops: b.rooms[0].countertops.map((t) => ({ ...t, roomMaterials: null })) }));
  });

  it("reports a resize and other details without prices", () => {
    const a = snapshot([cabinet("1")]);
    const b = snapshot([cabinet("1", { width_mm: 800 }, { width: 800, boardThickness: 19 })]);
    const diff = diffDesignVersions(a, b);
    expect(diff.changes).toEqual([
      { kind: "size", part: "Kutia 1", before: "600 × 820 × 560 mm", after: "800 × 820 × 560 mm", delta: null },
      { kind: "other", part: "Detaje të tjera", before: "—", after: "Kutia 1", delta: null },
    ]);
    expect(diff.delta).toBeNull();
  });
});
