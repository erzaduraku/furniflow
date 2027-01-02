import { describe, expect, it } from "vitest";

import { diffDesignVersions, type DesignSnapshot } from "@/features/changes/diff";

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

describe("diffDesignVersions", () => {
  it("reports nothing for identical designs, whatever the key order", () => {
    const a = snapshot([cabinet("1")]);
    const b = snapshot([cabinet("1", {}, { materials: { front: "white" } })]);
    expect(diffDesignVersions(a, b)).toEqual({ changes: [] });
  });

  it("types the changes, groups equal handle changes", () => {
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
    const diff = diffDesignVersions(a, b);
    expect(diff.changes.map((c) => c.kind).sort()).toEqual(["added", "hardware", "layout", "removed", "worktop"]);
    expect(diff.changes.find((c) => c.kind === "hardware")).toMatchObject({ part: "Dorezat", before: "Pa doreza", after: "Shufër 160 mm × 2" });
    expect(diff.changes.find((c) => c.kind === "layout")).toMatchObject({ before: "Derë", after: "3 sirtarë" });
  });

  it("reports a resize and other details", () => {
    const a = snapshot([cabinet("1")]);
    const b = snapshot([cabinet("1", { width_mm: 800 }, { width: 800, boardThickness: 19 })]);
    const diff = diffDesignVersions(a, b);
    expect(diff.changes).toEqual([
      { kind: "size", part: "Kutia 1", before: "600 × 820 × 560 mm", after: "800 × 820 × 560 mm" },
      { kind: "other", part: "Detaje të tjera", before: "—", after: "Kutia 1" },
    ]);
  });
});
