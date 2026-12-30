import { beforeEach, describe, expect, it, vi } from "vitest";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { KITCHEN_LABELS } from "@/features/kitchen/labels";
import { EMPTY_RECORD, parseRecord, shownRecord } from "@/features/kitchen/record";
import { followHistory, pickKitchen, pickShape, pinWall, revertChange, setFinish } from "@/features/kitchen/step-actions";
import { useKitchenWizard } from "@/features/kitchen/store";
import { describeKitchen } from "@/features/portal/facts";
import { kitchenFront } from "@/features/portal/front-view";
import { designHref, editorHref, isKitchenProject, type HubRoom } from "@/features/projects/hub";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import type { RoomDocument } from "@/features/rooms/types";
import { buildStopLabels } from "@/features/walkin/stop-lines";
import { chooseKitchen, chooseShape, fitKitchen, type KitchenInput } from "@/lib/kitchen/choose";
import { kindOf } from "@/lib/kitchen/cabinets";
import { applyFinishes, currentFinishes, type KitchenFinishes } from "@/lib/kitchen/finishes";
import { FIT_LABELS } from "@/lib/kitchen/labels";
import { isEditedByHand, kitchenSignature } from "@/lib/kitchen/signature";
import { lacksWorktopMaterial } from "@/lib/kitchen/summary";
import { isFillerItem, kitchenRuns } from "@/lib/kitchen/units";
import type { Pins } from "@/lib/kitchen/wall-sets";
import { KITCHEN_TEMPLATES, type KitchenTemplate } from "@/lib/templates";
import nextConfig from "@/next.config";

import { kitchenRoom } from "./helpers/kitchen-room";

const ROOMS = { small: kitchenRoom(3200, 2450), medium: kitchenRoom(4200, 3600, { sill: 900 }), large: kitchenRoom(5200, 4200) };
const [L, ROW, , ISLAND] = KITCHEN_TEMPLATES;

/** Ids of its own, so they never meet the ids of the room. */
function fixedIds() {
  let n = 0;
  return () => `ffffffff-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}
/** Ids by order of appearance: a shape tries other kitchens too, which uses up some. */
function plain<T>(value: T): T {
  const seen = new Map<string, string>();
  return JSON.parse(JSON.stringify(value).replace(/ffffffff-0000-4000-8000-\d{12}/g, (id) => seen.get(id) ?? seen.set(id, `#${seen.size}`).get(id)!));
}

const empty = (room: RoomDocument): LayoutDocument => ({ projectId: room.projectId, roomId: room.id, cabinets: [], countertops: [], objects: [], materialDefaults: {} });
const input = (room: RoomDocument, pins: Pins, finishes: Partial<KitchenFinishes>): Omit<KitchenInput, "template"> => ({ pins, finishes, current: empty(room), makeId: fixedIds() });

describe("a card and a shape give the same kitchen", () => {
  for (const [name, room] of Object.entries(ROOMS))
    for (const template of KITCHEN_TEMPLATES)
      it.each<[string, Pins, Partial<KitchenFinishes>]>([
        ["nothing chosen", {}, {}],
        ["a wall and finishes chosen", { fridge: room.walls[1].id }, { fronts: "oak", worktop: "beton", handle: "steel" }],
      ])(`${template.id}, ${name} room, %s`, (_, pins, finishes) => {
        const shape = chooseShape(room, template.shape, input(room, pins, finishes));
        expect(shape.template.id).toBe(template.id);
        const card = chooseKitchen(room, { ...input(room, pins, finishes), template });
        expect(plain(shape.fit)).toEqual(plain(card.fit));
        if (!card.fit.ok || !shape.fit.ok) return;
        const [a, b] = [plain(card.fit.layout), plain(shape.fit.layout)];
        expect(describeKitchen(room, b, PREVIEW_CATALOG)).toBe(describeKitchen(room, a, PREVIEW_CATALOG));
        expect(kitchenFront(room, a)).not.toBeNull();
        expect(kitchenFront(room, b)).toEqual(kitchenFront(room, a));
        expect(buildStopLabels(room, b, PREVIEW_CATALOG)).toEqual(buildStopLabels(room, a, PREVIEW_CATALOG));
      });
});

describe("step 3", () => {
  const layout = () => useLayoutEditor.getState().doc!;
  const record = () => useKitchenWizard.getState().record;
  const editor = () => useLayoutEditor.getState();
  const wallOf = (kind: string) => {
    const cabinet = layout().cabinets.find((c) => kindOf(c.config) === kind);
    return kitchenRuns(roomContext(ROOMS.large), layout()).find((r) => r.units.some((u) => u.id === cabinet?.id))?.frame.wallId;
  };
  const open = (room: RoomDocument) => {
    useRoomEditor.getState().load(room, "t", true);
    editor().load(room, { cabinets: [], countertops: [], objects: [], materialDefaults: {}, unplaced: [] } as never, true, room.projectId, PREVIEW_CATALOG);
    useKitchenWizard.getState().reset(room.id);
  };
  const removeOne = () => editor().apply((d) => ({ ...d, cabinets: d.cabinets.filter((c) => c.id !== d.cabinets.findLast((x) => !isFillerItem(x))?.id) }));

  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    open(ROOMS.large);
    return () => vi.unstubAllGlobals();
  });

  it("keeps an empty room empty until a kitchen is chosen", () => {
    pinWall("fridge", ROOMS.large.walls[1].id);
    setFinish({ fronts: "oak" });
    expect(layout().cabinets).toHaveLength(0);
    expect(editor().past).toHaveLength(0);
  });

  it("counts the chosen wall for a card, a shape and a wall change", () => {
    // Not where either of the two kitchens has its fridge by itself.
    const wall = ROOMS.large.walls[2].id;
    pinWall("fridge", wall);
    expect(pickKitchen(L)).toMatchObject({ status: "done" });
    expect(wallOf("fridge")).toBe(wall);
    expect(pickShape("u")).toMatchObject({ status: "done" });
    expect(record().pins.fridge).toBe(wall);
    expect(wallOf("fridge")).toBe(wall);
    pinWall("fridge", undefined);
    expect(pickKitchen(L)).toMatchObject({ status: "done" });
    expect(wallOf("fridge")).not.toBe(wall);
    expect(pinWall("fridge", wall)).toEqual({ status: "done" });
    expect(wallOf("fridge")).toBe(wall);
  });

  it("keeps the old wall and says why when the kitchen does not fit with the new one", () => {
    const [a, b] = ROOMS.small.walls;
    open(ROOMS.small);
    pickKitchen(ROW);
    const [before, chosen] = [layout(), record()];
    expect(pinWall("fridge", b.id)).toEqual({ status: "failed", reason: expect.stringMatching(/^Nuk hyn: muri D/) });
    expect([layout(), record()]).toEqual([before, chosen]);
    // The room does have walls for a row; it is the two choices that do not go together.
    expect(pinWall("sink", a.id)).toEqual({ status: "done" });
    expect(pinWall("hob", b.id)).toEqual({ status: "failed", reason: FIT_LABELS.pinsApart });
    expect(record().pins).toEqual({ sink: a.id });
  });

  it("gives up the walls for a kitchen that only fits without them, and says so", () => {
    open(ROOMS.small);
    pinWall("fridge", ROOMS.small.walls[1].id);
    expect(pickKitchen(ROW)).toEqual({ status: "done", note: KITCHEN_LABELS.pinsDropped });
    expect(record().pins).toEqual({});
  });

  it("does not take a wall for a hob that stands on the island", () => {
    pickKitchen(ISLAND);
    const before = layout();
    expect(pinWall("hob", ROOMS.large.walls[1].id)).toEqual({ status: "failed", reason: FIT_LABELS.hobOnIsland });
    expect(layout()).toBe(before);
    expect(record().pins).toEqual({});
    pickKitchen(L);
    expect(pinWall("hob", ROOMS.large.walls[1].id)).toEqual({ status: "done" });
    // Only the wall of the hob is given up.
    open(ROOMS.large);
    const wall = ROOMS.large.walls[2].id;
    pinWall("fridge", wall);
    pinWall("hob", ROOMS.large.walls[1].id);
    expect(pickKitchen(ISLAND)).toEqual({ status: "done", note: KITCHEN_LABELS.hobDropped });
    expect(record().pins).toEqual({ fridge: wall });
    expect(wallOf("fridge")).toBe(wall);
  });

  it("keeps the colours of another step when the same kitchen is fitted again", () => {
    pickKitchen(L);
    editor().apply((d) => applyFinishes(d, { fronts: "sage" }));
    pickShape("l");
    expect(currentFinishes(layout()).fronts).toBe("sage");
    pickKitchen(L);
    expect(currentFinishes(layout()).fronts).toBe("sage");
    pickKitchen(ROW);
    expect(currentFinishes(layout()).fronts).toBe(ROW.fronts);
  });

  it("does not pretend to move back a sink whose wall the user chose", () => {
    open(ROOMS.small);
    pickKitchen(L);
    expect(pinWall("sink", ROOMS.small.walls[2].id)).toEqual({ status: "done" });
    const [before, chosen] = [layout(), record()];
    expect(revertSink()).toEqual({ status: "failed", reason: KITCHEN_LABELS.sinkPinned });
    expect([layout(), record()]).toEqual([before, chosen]);
  });

  it("keeps a choice that changes nothing through undo, and lets it repaint single cabinets", () => {
    const stop = followHistory();
    pickKitchen(ROW);
    const steps = editor().past.length;
    expect(setFinish({ fronts: ROW.fronts })).toEqual({ status: "done" });
    expect(editor().past).toHaveLength(steps);
    removeOne();
    editor().undo();
    expect(record().finishes).toEqual({ fronts: ROW.fronts });
    pickKitchen(L);
    expect(currentFinishes(layout()).fronts).toBe(ROW.fronts);

    editor().apply((d) => ({ ...d, cabinets: d.cabinets.map((c, i) => (i === 0 ? { ...c, config: { ...c.config, materials: { ...c.config.materials, front: "preview:sage" } } } : c)) }));
    setFinish({ fronts: ROW.fronts });
    expect(layout().cabinets[0].config.materials.front).toBeNull();
    stop();
  });

  it("uses the kitchen's own finishes until one is chosen, then keeps that one", () => {
    pickKitchen(L);
    expect(currentFinishes(layout())).toEqual({ fronts: L.fronts, worktop: L.worktop, handle: L.handle });
    pickKitchen(ROW);
    expect(currentFinishes(layout())).toEqual({ fronts: ROW.fronts, worktop: ROW.worktop, handle: ROW.handle });
    const before = kitchenSignature(layout());
    setFinish({ fronts: "sage" });
    expect(kitchenSignature(layout())).toBe(before);
    pickKitchen(L);
    expect(currentFinishes(layout())).toEqual({ fronts: "sage", worktop: L.worktop, handle: L.handle });
  });

  it("asks before it replaces a kitchen changed by hand, and undo brings everything back", () => {
    const stop = followHistory();
    pickKitchen(L);
    const [first, chosen] = [layout(), record()];
    expect(pickKitchen(ROW)).toMatchObject({ status: "done" });
    expect(record().templateId).toBe(ROW.id);
    editor().undo();
    expect(layout()).toEqual(first);
    expect(record()).toEqual(chosen);
    expect(removeOne()).toBe(true);
    const edited = layout();
    expect(pickKitchen(ROW)).toEqual({ status: "confirm" });
    expect(pickShape("row")).toEqual({ status: "confirm" });
    expect(pinWall("hob", ROOMS.large.walls[0].id)).toEqual({ status: "confirm" });
    expect(layout()).toBe(edited);
    expect(pickKitchen(ROW, true)).toMatchObject({ status: "done" });
    stop();
  });

  it("does not ask after \"Ktheje\"", () => {
    const tries = Object.values(ROOMS).flatMap((room) => KITCHEN_TEMPLATES.map((t) => ({ room, t })));
    let reverted = 0;
    for (const { room, t } of tries) {
      open(room);
      if (pickKitchen(t).status !== "done") continue;
      for (const change of record().changes.filter((c) => c.revert)) {
        if (revertChange(change).status !== "done") continue;
        reverted++;
        expect(isEditedByHand(layout(), record().signature)).toBe(false);
      }
    }
    expect(reverted).toBeGreaterThan(0);
  });

  /** Fits the kitchen and takes back every change but the sink; gives the ids of those that went back. */
  const revertAllButSink = (room: RoomDocument, template: KitchenTemplate) => {
    open(room);
    expect(pickKitchen(template)).toMatchObject({ status: "done" });
    for (const change of record().changes.filter((c) => c.revert && c.id !== "sink")) revertChange(change);
    return record().reverted;
  };
  const revertSink = () => revertChange(record().changes.find((c) => c.id === "sink")!);

  it.each<[string, RoomDocument, KitchenTemplate]>([
    ["the same walls", kitchenRoom(4200, 2400), L],
    ["an L that turns to the other corner", kitchenRoom(4200, 2900), L],
    ["an island", kitchenRoom(3150, 3400), ISLAND],
  ])("keeps what was taken back when the sink goes back: %s", (_, room, template) => {
    const reverted = [...revertAllButSink(room, template)];
    expect(reverted.length).toBeGreaterThan(0);
    const [before, chosen, steps] = [layout(), record(), editor().past.length];
    // Without the fix at least one of them is a change of the new fit again.
    const plainFit = fitKitchen(room, { template, pins: {}, finishes: {}, current: before, ignoreWater: true });
    if (!plainFit.ok) throw new Error(plainFit.reason);
    expect(plainFit.changes.some((c) => reverted.includes(c.id))).toBe(true);

    expect(revertSink()).toEqual({ status: "done" });
    expect(record().reverted).toEqual(reverted);
    expect(record().changes.filter((c) => c.id === "sink" || reverted.includes(c.id))).toEqual([]);
    expect(validateLayout(roomContext(room), layout())).toEqual([]);
    expect(isEditedByHand(layout(), record().signature)).toBe(false);

    expect(editor().past).toHaveLength(steps + 1);
    const stop = followHistory();
    editor().undo();
    expect(layout()).toEqual(before);
    expect(record()).toEqual(chosen);
    stop();
  });

  it("says in the list which one no longer fits once the sink is back", () => {
    const room = kitchenRoom(3850, 2900);
    const reverted = [...revertAllButSink(room, L)];
    expect(revertSink()).toEqual({ status: "done" });
    const [lost, ...rest] = record().changes;
    expect(reverted).toContain(lost.id);
    expect(lost).toMatchObject({ title: "Sirtarë: 50 cm (ishte 60)", reason: FIT_LABELS.revertLost, revert: { kind: "width", widthMm: 600 } });
    // The title tells the width that stands in the room.
    expect(layout().cabinets.find((c) => c.id === lost.itemIds[0])?.config.width).toBe(500);
    expect(rest.some((c) => reverted.includes(c.id))).toBe(false);
    expect(record().reverted).toEqual(reverted.filter((id) => id !== lost.id));
    expect(shownRecord(layout(), record()).changes[0]).toEqual(lost);
  });

  it("starts a fresh list with another kitchen", () => {
    expect(revertAllButSink(kitchenRoom(4200, 2900), L).length).toBeGreaterThan(0);
    pickKitchen(ROW);
    expect(record().reverted).toEqual([]);
  });

  it("remembers the choices of the room", () => {
    setFinish({ worktop: "beton" });
    pickKitchen(L);
    const saved = record();
    useKitchenWizard.getState().reset(null);
    expect(record()).toEqual(EMPTY_RECORD);
    useKitchenWizard.getState().reset(ROOMS.large.id);
    expect(record()).toEqual(saved);
  });
});

describe("work done by hand", () => {
  const fit = chooseKitchen(ROOMS.medium, { ...input(ROOMS.medium, {}, {}), template: L }).fit;
  if (!fit.ok) throw new Error(fit.reason);
  const layout = fit.layout;
  const signature = kitchenSignature(layout);
  const first = (change: (c: LayoutDocument["cabinets"][number]) => LayoutDocument["cabinets"][number]) => ({ ...layout, cabinets: layout.cabinets.map((c, i) => (i === 0 ? change(c) : c)) });

  it.each([
    ["untouched", layout, false],
    ["resized", first((c) => ({ ...c, config: { ...c.config, width: c.config.width + 50 } })), true],
    ["moved", first((c) => ({ ...c, placement: { ...c.placement, xMm: c.placement.xMm + 50 } })), true],
    ["made higher", first((c) => ({ ...c, config: { ...c.config, height: c.config.height + 20 } })), true],
    ["another kind", { ...layout, cabinets: layout.cabinets.map((c) => (c.config.type === "base_drawer" ? { ...c, config: { ...c.config, type: "base_double_door" as const } } : c)) }, true],
    ["another number of drawers", { ...layout, cabinets: layout.cabinets.map((c) => (c.config.type === "base_drawer" ? { ...c, config: { ...c.config, sections: c.config.sections.map((s) => ({ ...s, drawerCount: 5 })) } } : c)) }, true],
    ["dishwasher removed", { ...layout, objects: [] }, true],
    ["fillers changed by the room", { ...layout, cabinets: layout.cabinets.filter((c) => !isFillerItem(c)) }, false],
    ["removed", { ...layout, cabinets: layout.cabinets.slice(1) }, true],
    ["coloured", first((c) => ({ ...c, config: { ...c.config, colors: { ...c.config.colors, handle: "#123456" } } })), false],
  ])("%s", (_, after, edited) => expect(isEditedByHand(after, signature)).toBe(edited));

  it("is assumed when nothing is recorded, but not in an empty room", () => {
    expect(isEditedByHand(layout, null)).toBe(true);
    expect(isEditedByHand({ cabinets: [] }, null)).toBe(false);
  });

  it("a kitchen that did not come from the record has no card selected", () => {
    const own = { ...layout, cabinets: layout.cabinets.map((c) => ({ ...c, id: crypto.randomUUID() })) };
    const record = { ...EMPTY_RECORD, templateId: L.id, signature };
    expect(shownRecord(layout, record).templateId).toBe(L.id);
    expect(shownRecord(own, record).templateId).toBeNull();
    expect(shownRecord(own, EMPTY_RECORD).templateId).toBeNull();
  });
});

describe("the saved choices", () => {
  it("reads the format before pins, finishes and signature", () => {
    const changes = [{ id: "sink", title: "t", reason: "r", itemIds: ["a"], revert: { kind: "sink" } }];
    expect(parseRecord(JSON.stringify({ templateId: L.id, changes }))).toEqual({ templateId: L.id, changes, pins: {}, finishes: {}, reverted: [], signature: null });
  });

  it.each([null, "", "{", "null", "[]", '"x"', '{"templateId":5,"changes":"x","pins":3,"finishes":{"fronts":"gold"},"signature":1}', '{"templateId":"gone","changes":[]}'])("does not crash on %s", (text) => {
    expect(parseRecord(text)).toMatchObject({ templateId: null, changes: [], pins: {}, signature: null });
  });

  it("drops a finish that no longer exists", () => {
    expect(Object.keys(parseRecord('{"finishes":{"fronts":"gold","handle":"bar"}}').finishes)).toEqual(["handle"]);
  });
});

describe("where the design goes on", () => {
  const room = (id: string, roomType: string, cabinetCount: number): HubRoom => ({ id, name: id, roomType, cabinetCount, ceilingMm: 2600, widthMm: 3000, depthMm: 3000 });
  const href = (rooms: HubRoom[], isKitchen = true) => [designHref({ projectId: "p", rooms, isKitchen }), editorHref({ projectId: "p", rooms, isKitchen })];

  it.each<[string, HubRoom[], boolean, string, string]>([
    ["with cabinets", [room("k", "kitchen", 4)], true, "/projects/p/kitchen/k/rregullo", "/projects/p/rooms/k/furniture"],
    ["empty", [room("k", "kitchen", 0)], true, "/projects/p/kitchen/k/kuzhina", "/projects/p/rooms/k/furniture"],
    ["no room", [], true, "/projects/p/kitchen", "/projects/p/rooms"],
    ["kitchen is not the first room", [room("h", "hallway", 2), room("k", "kitchen", 3)], true, "/projects/p/kitchen/k/rregullo", "/projects/p/rooms/k/furniture"],
    ["furniture in another room only", [room("a", "hallway", 0), room("h", "hallway", 2)], true, "/projects/p/rooms/h/furniture", "/projects/p/rooms/h/furniture"],
    ["two kitchens", [room("a", "kitchen", 0), room("b", "kitchen", 3)], true, "/projects/p/kitchen/b/rregullo", "/projects/p/rooms/b/furniture"],
    ["another type", [room("h", "hallway", 2)], false, "/projects/p/rooms/h/furniture", "/projects/p/rooms/h/furniture"],
    ["another type, no room", [], false, "/projects/p/rooms", "/projects/p/rooms"],
  ])("%s", (_, rooms, isKitchen, design, editor) => expect(href(rooms, isKitchen)).toEqual([design, editor]));

  it("knows a kitchen project by its type or its first room", () => {
    expect([isKitchenProject("kitchen", undefined), isKitchenProject("other", "kitchen"), isKitchenProject(null, "hallway")]).toEqual([true, true, false]);
  });
});

describe("the end of the flow", () => {
  it("notices a worktop without a material", () => {
    const top = { id: "t", materialId: null } as unknown as LayoutDocument["countertops"][number];
    const doc = { ...empty(ROOMS.small), countertops: [top] };
    expect(lacksWorktopMaterial(doc)).toBe(true);
    expect(lacksWorktopMaterial({ ...doc, materialDefaults: { countertop: "m" } })).toBe(false);
    expect(lacksWorktopMaterial({ ...doc, countertops: [{ ...top, materialId: "m" }] })).toBe(false);
    expect(lacksWorktopMaterial(empty(ROOMS.small))).toBe(false);
  });

  it("sends the two old screens of step 3 to it", async () => {
    const to = { destination: "/projects/:id/kitchen/:roomId/kuzhina", permanent: false };
    expect(await nextConfig.redirects!()).toEqual([
      { source: "/projects/:id/kitchen/:roomId/gatshme", ...to },
      { source: "/projects/:id/kitchen/:roomId/pershtate", ...to },
    ]);
  });
});
