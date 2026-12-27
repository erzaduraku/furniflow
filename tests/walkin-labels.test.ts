import { describe, expect, it } from "vitest";

import { generateCountertops } from "@/features/furniture/layout/countertops";
import { newCabinet } from "@/features/furniture/layout/ops";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { STOP_LINES } from "@/features/walkin/labels";
import { buildStopLabels } from "@/features/walkin/stop-lines";

import { kitchenRoom } from "./helpers/kitchen-room";

const [front, countertop] = PREVIEW_CATALOG.materials;

const place = (type: Parameters<typeof newCabinet>[0], xMm: number, config: Partial<PlacedCabinet["config"]> = {}): PlacedCabinet => {
  const cabinet = newCabinet(type, crypto.randomUUID(), type, { xMm, yMm: 0 });
  return { ...cabinet, config: { ...cabinet.config, ...config } };
};

function layoutOf(cabinets: PlacedCabinet[]): LayoutDocument {
  const doc: LayoutDocument = { projectId: "p", roomId: "r", cabinets, countertops: [], materialDefaults: { front: front.id, countertop: countertop.id } };
  return { ...doc, countertops: generateCountertops(doc, () => crypto.randomUUID()).map((t) => ({ ...t, materialId: null })) };
}

describe("walk-in lines", () => {
  const bar = { handle: { type: "bar", length: 160, auto: false }, hardwareStyle: { handle: { style: "bar", finish: "black" } } } as Partial<PlacedCabinet["config"]>;

  it("name materials and handles the way the engine resolves them", () => {
    const lines = buildStopLabels(kitchenRoom(3200, 2450), layoutOf([place("base_drawer", 0, bar)]), PREVIEW_CATALOG);
    expect(lines.door).toEqual([STOP_LINES.entering, "Kuzhinë në një rresht · 3.20 × 2.45 m"]);
    expect(lines.table[1]).toBe(`Frontet: ${front.name}`);
    expect(lines.counter[0]).toMatch(new RegExp(`^Banaku: ${countertop.name}, \\d+\\.\\d\\d m$`));
    expect(lines.counter[1]).toBe("Doreza: shufër e zezë mat 160 mm");
    // Nothing to say about sink, hob or fridge: the drawers' runners, as in the quotation; no doors, so no hinges.
    expect(lines.corner).toEqual(["Shinat e sirtarëve: shina nën sirtar"]);
    expect(lines.overview).toEqual(["1 kuti poshtë dhe banaku.", STOP_LINES.ask]);
  });

  it("say how a kitchen without handles opens", () => {
    const gola = { handle: { type: "none", length: 160, auto: false }, hardwareStyle: { handle: { style: "gola", finish: "black" } } } as unknown as Partial<PlacedCabinet["config"]>;
    const lines = buildStopLabels(kitchenRoom(3200, 2450), layoutOf([place("base_drawer", 0, gola)]), PREVIEW_CATALOG);
    expect(lines.counter[1]).toBe("Pa doreza: sirtarët hapen me profil gola");
  });

  it("say where the sink and the fridge stand only when it is so", () => {
    const room = kitchenRoom(4000, 3000);
    const kitchen = layoutOf([place("tall_fridge", 0), place("base_sink", 1200)]);
    const window = { id: "w", wallId: room.walls[0].id, type: "window", offsetMm: 1000, widthMm: 1200, heightMm: 1000, sillHeightMm: 1000, swing: "none", opensInward: false } as (typeof room.openings)[number];
    const withWindow = buildStopLabels({ ...room, openings: [window] }, kitchen, PREVIEW_CATALOG).corner;
    expect(withWindow[0]).toBe("Lavamani nën dritare.");
    expect(withWindow[1]).toMatch(/^Frigoriferi në fund të murit /);
    expect(buildStopLabels({ ...room, openings: [] }, kitchen, PREVIEW_CATALOG).corner[0]).toMatch(/^Frigoriferi/);
  });

  it("never give more than two lines, and leave out what the catalog does not know", () => {
    const empty: LayoutDocument = { projectId: "p", roomId: "r", cabinets: [], countertops: [], materialDefaults: { front: "gone" } };
    const lines = buildStopLabels(kitchenRoom(3200, 2450), empty, PREVIEW_CATALOG);
    expect(lines.counter).toEqual([]);
    expect(lines.corner).toEqual([]);
    expect(lines.overview).toEqual([STOP_LINES.ask]);
    expect(Object.values(lines).every((l) => l.length <= 2)).toBe(true);
  });
});
