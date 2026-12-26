import { describe, expect, it } from "vitest";

import { generateCountertops } from "@/features/furniture/layout/countertops";
import { newCabinet } from "@/features/furniture/layout/ops";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { buildStopLabels } from "@/features/walkin/labels";

describe("walk-in labels", () => {
  it("names materials and handles the way the engine resolves them", () => {
    const [front, countertop] = PREVIEW_CATALOG.materials;
    const cabinet = newCabinet("base_drawer", crypto.randomUUID(), "Sirtarët", { xMm: 0, yMm: 0 });
    cabinet.config = {
      ...cabinet.config,
      handle: { type: "bar", length: 160, auto: false },
      hardwareStyle: { handle: { style: "bar", finish: "black" }, runner: { type: "undermount", softClose: true, fullExtension: true, loadKg: 40 } },
    };
    const doc: LayoutDocument = { projectId: "p", roomId: "r", cabinets: [cabinet], countertops: [], materialDefaults: { front: front.id, countertop: countertop.id } };
    const layout = { ...doc, countertops: generateCountertops(doc, () => crypto.randomUUID()).map((t) => ({ ...t, materialId: null })) };
    const labels = buildStopLabels(layout, PREVIEW_CATALOG);

    expect(labels.door).toEqual([`Frontet: ${front.name}`]);
    expect(labels.counter).toEqual([`Banaku: ${countertop.name}`, "Doreza: shufër e zezë mat 160 mm"]);
    // No runner choice stored: the workshop default, as in the quotation; drawers only, so no hinges.
    expect(labels.corner).toEqual(["Shinat e sirtarëve: shina nën sirtar"]);
    expect(labels.overview).toEqual([...labels.door, ...labels.counter]);
  });

  it("leaves out what the kitchen does not have or the catalog does not know", () => {
    const layout: LayoutDocument = { projectId: "p", roomId: "r", cabinets: [], countertops: [], materialDefaults: { front: "gone" } };
    expect(Object.values(buildStopLabels(layout, PREVIEW_CATALOG)).flat()).toEqual([]);
  });
});
