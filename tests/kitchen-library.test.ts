import { describe, expect, it } from "vitest";

import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { objectsOf } from "@/features/furniture/layout/objects";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { componentOf, KITCHEN_COMPONENTS, widthsOf } from "@/lib/kitchen/components";
import { KITCHEN_GROUPS } from "@/lib/kitchen/components/groups";
import { editKitchen } from "@/lib/kitchen/edit";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { dropCard, placeCard, type LibraryCard } from "@/lib/kitchen/place-card";
import { wallKeys } from "@/lib/kitchen/places";
import { whyRefused } from "@/lib/kitchen/refusals";
import { alongOf } from "@/lib/kitchen/run-frame";
import { itemsToSave, savedItemsSchema } from "@/lib/kitchen/saved-components";
import { findUnit, kitchenRuns } from "@/lib/kitchen/units";
import { freeObjects } from "@/lib/kitchen/wall-view";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(5200, 4600);
const ctx = roomContext(room);
const empty: LayoutDocument = { projectId: room.projectId, roomId: room.id, cabinets: [], countertops: [], objects: [], materialDefaults: {} };
const wall = room.walls[1].id;
const card = (componentId: string, widthMm: number): LibraryCard => ({ kind: "item", name: componentId, item: { componentId, widthMm } });
const group = (id: string): LibraryCard => {
  const g = KITCHEN_GROUPS.find((x) => x.id === id)!;
  return { kind: "group", name: g.name, group: g };
};
const object = (catalogId: string): LibraryCard => ({ kind: "object", name: catalogId, catalogId });

function kitchen() {
  const options = { makeId: idFactory(), rules: DEFAULT_FILLER_RULES };
  let layout = empty;
  const good = (placed: ReturnType<typeof placeCard>, name: string) => {
    if ("reason" in placed) throw new Error(`${name}: ${placed.reason}`);
    expect(validateLayout(ctx, placed.layout)).toEqual([]);
    layout = placed.layout;
    return placed;
  };
  return {
    now: () => layout,
    add: (c: LibraryCard, prefer: string | null = wall) => good(placeCard(ctx, layout, c, { ...options, prefer }), c.name),
    drop: (c: LibraryCard, atMm: number, key = `${wall}:base`) => good(dropCard(ctx, layout, c, key, atMm, options), c.name),
    tryDrop: (c: LibraryCard, atMm: number, key = `${wall}:base`) => dropCard(ctx, layout, c, key, atMm, options),
    unit: (id: string) => findUnit(kitchenRuns(ctx, layout), id)!,
  };
}

describe("cards of Shto", () => {
  it("build a whole modern kitchen in an empty room", () => {
    const k = kitchen();
    k.add(group("lart-frigorifer-furre"));
    k.add(group("larje"));
    k.add(card("pllake-sirtare", 800));
    k.add(card("lart-2-dyer", 800));
    k.add(card("lart-2-dyer", 800));
    k.add(group("ishull-ruajtje"));
    k.add(object("llambe-varur"));
    const types = k.now().cabinets.map((c) => componentOf(c.config)?.id);
    for (const id of ["frigorifer-inkaso", "kolone-furre-mikrovale", "lavaman", "pllake-sirtare", "lart-2-dyer", "ishull-cekt"]) expect(types).toContain(id);
    expect(objectsOf(k.now()).map((o) => o.catalogId)).toEqual(expect.arrayContaining(["pjatalarese-60", "llambe-varur"]));
    const again = JSON.parse(JSON.stringify(k.now())) as LayoutDocument;
    expect(kitchenRuns(ctx, again)).toEqual(kitchenRuns(ctx, k.now()));
  });

  it("go where they are let go", () => {
    const k = kitchen();
    const [first] = k.drop(card("sirtare-3", 600), 2000).ids;
    expect(k.unit(first).unit.s).toBe(1700);
    // Near the end of the free stretch it goes against the wall.
    const [second] = k.drop(card("sirtare-3", 600), 380).ids;
    expect(k.unit(second).unit.s).toBe(0);
    // Over the right half of a cabinet it goes beside it.
    const [third] = k.drop(card("lavaman", 800), 2200).ids;
    expect(k.unit(third).unit.s).toBe(2300);
    // An upper cabinet goes to the upper row of the same wall.
    const [upper] = k.drop(card("lart-2-dyer", 800), 2700).ids;
    expect(k.unit(upper).run.level).toBe("upper");
    expect(k.unit(upper).unit.s).toBe(2300);
  });

  it("say why they cannot go there and change nothing", () => {
    const k = kitchen();
    expect(k.tryDrop(card("rresht-dyte", 800), 2000)).toHaveProperty("reason");
    expect(k.tryDrop(group("dyer-aspirator"), 2000)).toHaveProperty("reason");
    expect(k.now()).toBe(empty);
  });

  it("a second island is refused", () => {
    const k = kitchen();
    k.add(group("ishull-gatimi"));
    expect(placeCard(ctx, k.now(), group("ishull-ruajtje"), { makeId: idFactory(), rules: DEFAULT_FILLER_RULES })).toHaveProperty("reason");
  });

  it("nothing tall goes on an island and no dishwasher stands alone", () => {
    const k = kitchen();
    expect(placeCard(ctx, empty, card("pjatalarese-60", 600), { makeId: idFactory(), rules: DEFAULT_FILLER_RULES })).toHaveProperty("reason");
    k.add(group("ishull-gatimi"));
    const island = kitchenRuns(ctx, k.now()).find((r) => r.frame.wallId === null)!.key;
    expect(k.tryDrop(card("ushqime-1", 600), 100, island)).toHaveProperty("reason");
    const { ids } = k.add(card("ushqime-1", 600), "island");
    expect(k.unit(ids[0]).run.frame.wallId).not.toBeNull();
  });

  it("a second row always has the upper row under it", () => {
    const k = kitchen();
    const [left] = k.drop(card("lart-2-dyer", 800), 500).ids;
    k.drop(card("lart-2-dyer", 800), 3000);
    expect(k.tryDrop(card("rresht-dyte", 800), 1800)).toHaveProperty("reason");
    const [top] = k.add(card("rresht-dyte", 800)).ids;
    expect(k.unit(top).unit.s).toBe(k.unit(left).unit.s);
    const refused = { type: "remove", id: left } as const;
    expect(editKitchen(ctx, k.now(), refused, idFactory())).toBeNull();
    expect(whyRefused(ctx, k.now(), refused)).toContain("rreshti i dytë");
    expect(editKitchen(ctx, k.now(), { type: "remove", id: top }, idFactory())).not.toBeNull();
  });

  it("a dragged object or group stays at the wall it was let go on", () => {
    const k = kitchen();
    k.drop(object("frigorifer-60"), 3000);
    const [thing] = freeObjects(k.now());
    const frame = wallKeys(ctx, wall)[0].frame;
    expect(Math.abs(alongOf(frame, thing.box.origin) + 300 - 3000)).toBeLessThan(200);
    const narrow = kitchen();
    narrow.drop(card("sirtare-3", 1200), 700);
    narrow.drop(card("sirtare-3", 1200), 2300);
    narrow.drop(card("sirtare-3", 1200), 3900);
    expect(narrow.tryDrop(group("tre-sirtare"), 2000)).toHaveProperty("reason");
  });

  it("a workshop preset still gets two doors when it is wide", () => {
    const k = kitchen();
    const preset = KITCHEN_COMPONENTS.find((c) => c.type(0) === "base_single_door" && !widthsOf({ component: c.id }))!;
    const [id] = k.add(card(preset.id, preset.widths[0])).ids;
    const wide = editKitchen(ctx, k.now(), { type: "resize", id, widthMm: 900 }, idFactory())!;
    expect(wide.layout.cabinets.find((c) => c.id === id)!.config.type).toBe("base_double_door");
  });

  it("groups use the free stretch under the pointer", () => {
    const k = kitchen();
    k.drop(card("sirtare-3", 600), 2000);
    const { ids } = k.drop(group("larje"), 900);
    expect(Math.max(...ids.map((id) => k.unit(id).unit.s))).toBeLessThan(1700);
  });

  it.each(["frigorifer-60", "frigorifer-70", "verore-15", "verore-60", "lavatrice-60", "aspirator-tavani-90", "frigorifer-amerikan", "tv-65", "karrige", "tavoline-buke-180", "llambe-varur", "spot"])("object %s finds a place", (id) => {
    const k = kitchen();
    k.add(group("larje"));
    k.add(object(id));
    expect(objectsOf(k.now()).some((o) => o.catalogId === id)).toBe(true);
    expect(freeObjects(k.now())).toHaveLength(1);
  });
});

describe("Të miat", () => {
  it("come back as they were saved", () => {
    const k = kitchen();
    const base = k.add(group("larje")).ids;
    const upper = k.add(card("lart-2-dyer", 800)).ids;
    const items = itemsToSave(ctx, k.now(), [...upper, ...base])!;
    expect(items).toHaveLength(3);
    const parsed = savedItemsSchema.parse(JSON.parse(JSON.stringify(items)));
    const next = kitchen();
    const { ids } = next.add({ kind: "saved", name: "Larja ime", saved: { id: "x", name: "Larja ime", items: parsed } });
    expect(ids).toHaveLength(3);
    const at = (kit: typeof k, list: string[]) => list.map((id) => kit.unit(id).unit).sort((a, b) => a.kind.localeCompare(b.kind)).map((u) => [u.kind, u.widthMm]);
    expect(at(next, ids)).toEqual(at(k, [...base, ...upper]));
  });

  it("a single one can be let go on the wall", () => {
    const k = kitchen();
    const { ids } = k.add(card("sirtare-4", 600));
    const items = itemsToSave(ctx, k.now(), ids)!;
    const placed = k.drop({ kind: "saved", name: "Imja", saved: { id: "x", name: "Imja", items } }, 3000);
    expect(k.unit(placed.ids[0]).unit.s).toBe(2700);
  });

  it("are not taken from two walls at once", () => {
    const k = kitchen();
    const ids = [...k.add(card("sirtare-3", 600), room.walls[0].id).ids, ...k.add(card("sirtare-3", 600), wall).ids];
    expect(itemsToSave(ctx, k.now(), ids)).toBeNull();
  });
});
