import { beforeEach, describe, expect, it } from "vitest";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { clickUnit, duplicate, editRow, paint, remove, select, setTool, shift } from "@/features/kitchen/editor/actions";
import { beginDrag, cancelDrag, commitTyped, dragTo, endDrag, typeKey } from "@/features/kitchen/editor/gestures";
import { resetTools, useTools } from "@/features/kitchen/editor/tools-store";
import type { Drag } from "@/lib/kitchen/direct";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { frontMaterial, hasFront } from "@/lib/kitchen/paint";
import { cornersOf, findUnit, isFillerItem, kitchenRuns } from "@/lib/kitchen/units";
import { KITCHEN_TEMPLATES } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(5200, 4200);
const ctx = roomContext(room);
const editor = () => useLayoutEditor.getState();
const doc = () => editor().doc!;
const units = () => kitchenRuns(ctx, doc()).flatMap((r) => r.units);
const drawer = () => units().find((u) => u.kind === "drawer")!;
const widthOf = (id: string) => findUnit(kitchenRuns(ctx, doc()), id)!.unit.widthMm;
const at = { x: 0, y: 0 };
const type = (text: string) => [...text].forEach((key) => expect(typeKey(key)).toBe(true));

beforeEach(() => {
  const fit = fitTemplateToRoom(KITCHEN_TEMPLATES.find((t) => t.shape === "l")!, room, { makeId: idFactory() });
  if (!fit.ok) throw new Error(fit.reason);
  editor().load(room, { cabinets: [], countertops: [], objects: [], materialDefaults: {}, unplaced: [] } as never, true, room.projectId, PREVIEW_CATALOG);
  editor().apply(() => fit.layout);
  useLayoutEditor.setState({ past: [], future: [] });
  resetTools();
});

/** Exactly one step was added, it is valid, and undo brings the kitchen back as it was. */
function oneStep(before: ReturnType<typeof doc>) {
  expect(editor().past).toHaveLength(1);
  expect(editor().preview).toBeNull();
  expect(validateLayout(ctx, doc())).toEqual([]);
  editor().undo();
  expect(doc()).toBe(before);
}

describe("one gesture is one undo step", () => {
  it("pulls an edge through several widths", () => {
    const [before, { id, widthMm }] = [doc(), drawer()];
    const drag: Drag = { kind: "width", id, edge: "right" };
    beginDrag(drag, at);
    for (const delta of [-20, -60, -110]) dragTo(drag, delta, at);
    expect(doc()).toBe(before);
    expect(editor().preview).not.toBeNull();
    endDrag();
    expect(widthOf(id)).toBe(widthMm - 100);
    oneStep(before);
  });

  it("puts a typed number in place of the drag, during it and right after it", () => {
    const [before, { id, widthMm }] = [doc(), drawer()];
    const drag: Drag = { kind: "width", id, edge: "right" };
    const typed = widthMm - 60;
    beginDrag(drag, at);
    dragTo(drag, -60, at);
    type(String(typed));
    expect(commitTyped()).toBe(true);
    // The pointer is still down: the rest of its way counts for nothing.
    dragTo(drag, -160, at);
    endDrag();
    expect(widthOf(id)).toBe(typed);
    oneStep(before);

    useLayoutEditor.setState({ past: [], future: [] });
    beginDrag(drag, at);
    dragTo(drag, -110, at);
    endDrag();
    type(`${typed / 10}`.replace(".", ","));
    commitTyped();
    expect(widthOf(id)).toBe(typed);
    type("500000".slice(0, 4));
    commitTyped();
    expect(widthOf(id)).toBe(typed);
    expect(useTools.getState().message).toMatchObject({ tone: "refused" });
    oneStep(before);
  });

  it("goes back when it is let go where nothing fits, and when Esc is pressed", () => {
    const [before, { id }] = [doc(), drawer()];
    const drag: Drag = { kind: "width", id, edge: "right" };
    beginDrag(drag, at);
    dragTo(drag, 4000, at);
    expect(useTools.getState().gesture!.outcome.reason).toMatch(/cm/);
    expect(editor().preview).toBeNull();
    endDrag();
    expect(useTools.getState().message).toMatchObject({ tone: "refused" });
    beginDrag(drag, at);
    dragTo(drag, -110, at);
    cancelDrag();
    dragTo(drag, -160, at);
    endDrag();
    expect([doc(), editor().past, editor().preview]).toEqual([before, [], null]);
  });

  it("moves, copies, raises the upper row and paints", () => {
    const before = doc();
    const runs = kitchenRuns(ctx, before).filter((r) => r.level === "base");
    const moved = runs.flatMap((r) => r.units).some((u) => u.kind !== "corner" && shift([u.id], 1));
    expect(moved).toBe(true);
    oneStep(before);

    useLayoutEditor.setState({ past: [], future: [] });
    const upper = units().find((u) => u.kind === "upper")!;
    const lift: Drag = { kind: "height", id: upper.id };
    beginDrag(lift, at);
    for (const delta of [10, 33, 52]) dragTo(lift, delta, at);
    endDrag();
    expect(doc().cabinets.find((c) => c.id === upper.id)!.placement.elevationMm).toBe(before.cabinets.find((c) => c.id === upper.id)!.placement.elevationMm + 50);
    oneStep(before);

    useLayoutEditor.setState({ past: [], future: [] });
    const some = units().find((u) => u.kind === "drawer" || u.kind === "door" || u.kind === "upper")!;
    if (duplicate([some.id], 4)) {
      const { selected, message } = useTools.getState();
      if (selected!.length < 4) expect(message).toMatchObject({ tone: "info", text: expect.stringContaining(`${selected!.length} nga 4`) });
      oneStep(before);
    } else expect(useTools.getState().message).toMatchObject({ tone: "refused" });

    useLayoutEditor.setState({ past: [], future: [] });
    const two = before.cabinets.filter(hasFront).slice(0, 2).map((c) => c.id);
    paint(two, "preview:oak");
    for (const id of two) expect(frontMaterial(doc(), doc().cabinets.find((c) => c.id === id)!)).toBe("preview:oak");
    oneStep(before);

    useLayoutEditor.setState({ past: [], future: [] });
    expect(remove(two)).toBe(true);
    oneStep(before);
  });
});

describe("after a gesture", () => {
  const pull = () => {
    const { id } = drawer();
    const drag: Drag = { kind: "width", id, edge: "right" };
    beginDrag(drag, at);
    dragTo(drag, -110, at);
    endDrag();
    return id;
  };

  it("a new selection takes the size box away, so a typed number changes nothing", () => {
    pull();
    const after = doc();
    select([]);
    expect(useTools.getState().gesture).toBeNull();
    expect([typeKey("6"), commitTyped(), doc()]).toEqual([false, false, after]);
  });

  it("removes a cabinet together with the filler beside it, in whatever order they were chosen", () => {
    const before = doc();
    const filler = before.cabinets.find(isFillerItem);
    const ids = filler ? [units().find((u) => u.kind === "door")!.id, filler.id] : [];
    if (!filler) throw new Error("the kitchen has no filler");
    for (const chosen of [ids, [...ids].reverse()]) {
      useLayoutEditor.setState({ past: [], future: [] });
      expect(remove(chosen)).toBe(true);
      expect(doc().cabinets.some((c) => chosen.includes(c.id))).toBe(false);
      oneStep(before);
    }
  });

  it("moves the cabinets of two rows with one key", () => {
    const before = doc();
    const rows = kitchenRuns(ctx, before).filter((r) => r.frame.wallId === room.walls[0].id);
    const index = (id: string) => findUnit(kitchenRuns(ctx, doc()), id)!.index;
    const corners = cornersOf(before);
    const chosen = rows.map((r) => [...r.units].reverse().find((u) => (u.kind === "door" || u.kind === "upper") && !corners.has(u.id))!.id);
    const was = chosen.map(index);
    expect(chosen).toHaveLength(2);
    expect(shift(chosen, -1)).toBe(true);
    expect(chosen.map(index)).toEqual(was.map((i) => i - 1));
    oneStep(before);
  });
});

describe("clicking with a tool", () => {
  it("selects one, adds with Shift and takes away again", () => {
    const [a, b] = units().map((u) => u.id);
    clickUnit(a, {}, []);
    expect(useTools.getState().selected).toEqual([a]);
    clickUnit(b, { shift: true }, [a]);
    expect(useTools.getState().selected).toEqual([a, b]);
    clickUnit(a, { shift: true }, [a, b]);
    expect(useTools.getState().selected).toEqual([b]);
  });

  it("paints one front, takes a finish over with Alt and paints all the same with Shift", () => {
    const [a, b, ...rest] = doc().cabinets.filter(hasFront).map((c) => c.id);
    const front = (id: string) => frontMaterial(doc(), doc().cabinets.find((c) => c.id === id)!);
    setTool("paint");
    clickUnit(a, {}, []);
    expect(useTools.getState().message).toMatchObject({ tone: "refused" });
    useTools.setState({ paint: { materialId: "preview:sage", mode: "one" } });
    clickUnit(a, {}, []);
    expect([front(a), front(b)]).toEqual(["preview:sage", front(rest[0])]);
    useTools.setState({ paint: { materialId: null, mode: "one" } });
    clickUnit(a, { alt: true }, []);
    expect(useTools.getState().paint.materialId).toBe("preview:sage");
    clickUnit(b, { shift: true }, []);
    expect(new Set([a, b, ...rest].map(front))).toEqual(new Set(["preview:sage"]));
    expect(editor().past).toHaveLength(2);
  });

  it("changes nothing for someone who may only look", () => {
    const before = doc();
    useLayoutEditor.setState({ canEdit: false });
    expect(beginDrag({ kind: "width", id: drawer().id, edge: "left" }, at)).toBe(false);
    expect(editRow([{ type: "remove", id: drawer().id }])).toBe(false);
    expect(doc()).toBe(before);
  });
});
