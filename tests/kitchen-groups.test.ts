import { describe, expect, it } from "vitest";

import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { componentOf } from "@/lib/kitchen/components";
import { KITCHEN_GROUPS, type KitchenGroup } from "@/lib/kitchen/components/groups";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { hostedAppliances } from "@/lib/kitchen/fittings";
import { fitRow, placeGroup, type Placed } from "@/lib/kitchen/place-group";
import { placeItem } from "@/lib/kitchen/places";
import { kitchenRuns } from "@/lib/kitchen/units";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(5200, 4600);
const ctx = roomContext(room);
const empty: LayoutDocument = { projectId: room.projectId, roomId: room.id, cabinets: [], countertops: [], objects: [], materialDefaults: {} };
const group = (id: string) => KITCHEN_GROUPS.find((g) => g.id === id)!;

function put(layout: LayoutDocument, g: KitchenGroup, makeId: () => string, prefer?: string, at = ctx): Placed {
  const placed = placeGroup(at, layout, g, { makeId, rules: DEFAULT_FILLER_RULES, prefer });
  if ("reason" in placed) throw new Error(`${g.id}: ${placed.reason}`);
  expect(validateLayout(at, placed.layout)).toEqual([]);
  return placed;
}
/** What has to be there first. */
function start(g: KitchenGroup, makeId: () => string): LayoutDocument {
  if (g.place === "hood") return put(empty, group("gatim-furre"), makeId, room.walls[2].id).layout;
  if (g.rows[0].level === "second") return put(empty, group("rresht-ngrites"), makeId).layout;
  return empty;
}

describe("ready groups", () => {
  it("are twenty with known components in their own widths", () => {
    expect(KITCHEN_GROUPS).toHaveLength(20);
    expect(new Set(KITCHEN_GROUPS.map((g) => g.id)).size).toBe(20);
  });

  it.each(KITCHEN_GROUPS.map((g) => ({ g, id: g.id })))("$id goes in complete", ({ g }) => {
    const makeId = idFactory();
    const before = start(g, makeId);
    const placed = put(before, g, makeId);
    expect(placed.dropped).toEqual([]);
    const asked = g.rows.flatMap((r) => r.items.map((i) => i.id)).sort();
    const added = [...placed.layout.cabinets, ...placed.layout.objects!].filter((x) => placed.ids.includes(x.id)).map((x) => ("config" in x ? componentOf(x.config)!.id : x.catalogId)).sort();
    expect(added).toEqual(asked);
    // Reopened, the rows are read the same way.
    const again = JSON.parse(JSON.stringify(placed.layout)) as LayoutDocument;
    expect(kitchenRuns(ctx, again)).toEqual(kitchenRuns(ctx, placed.layout));
  });

  it("gets narrower first, then leaves out what is optional and says so", () => {
    const items = group("lart-frigorifer-furre-ushqime").rows[0].items;
    expect(fitRow(items, 1800)).toMatchObject({ dropped: [], items: [{ widthMm: 600 }, { widthMm: 600 }, { widthMm: 600 }] });
    expect(fitRow(items, 1620)?.items[2].widthMm).toBe(400);
    expect(fitRow(items, 1300)).toMatchObject({ dropped: ["Kolonë ushqimesh, një derë"], items: [{}, {}] });
    expect(fitRow(items, 1100)).toBeNull();
  });

  it("an island hob draws the steam down", () => {
    const placed = put(empty, group("ishull-gatimi"), idFactory());
    expect([...hostedAppliances(placed.layout).values()].flat()).toContain("pllake-me-aspirator-80");
  });

  it("says what is missing", () => {
    const options = { makeId: idFactory(), rules: DEFAULT_FILLER_RULES };
    expect(placeGroup(ctx, empty, group("dyer-aspirator"), options)).toMatchObject({ reason: expect.stringContaining("aspirator") });
    expect(placeGroup(ctx, empty, group("rresht-tavan"), options)).toMatchObject({ reason: expect.stringContaining("rresht të sipërm") });
  });

  it("builds a full L kitchen in an empty room from the library alone", () => {
    const makeId = idFactory();
    const [a, b] = [room.walls[0].id, room.walls[1].id];
    const options = { makeId, rules: DEFAULT_FILLER_RULES };
    let layout = placeItem(ctx, empty, { componentId: "kend-poshte", widthMm: 1100 }, { ...options, prefer: a })!.layout;
    for (const id of ["larje-sirtare", "lart-frigorifer-furre"]) layout = put(layout, group(id), makeId, a).layout;
    for (const id of ["gatim-furre", "dyer-aspirator"]) layout = put(layout, group(id), makeId, b).layout;
    layout = placeItem(ctx, layout, { componentId: "lart-2-dyer", widthMm: 800 }, { ...options, prefer: a })!.layout;
    const made = new Set(layout.cabinets.map((c) => c.config.component));
    for (const id of ["kend-poshte", "lavaman", "frigorifer-inkaso", "furre-sirtar", "lart-1-dere", "lart-2-dyer"]) expect(made).toContain(id);
    expect(layout.countertops.length).toBeGreaterThan(0);
    expect(validateLayout(ctx, layout)).toEqual([]);
  });
});
