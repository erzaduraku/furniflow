import { describe, expect, it } from "vitest";

import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { widthLimits } from "@/lib/kitchen/arrange";
import { draggedRows, landingOf, moveEdits, parseSize, planDrag, planValue, pullableEdges, runPlan, type Drag } from "@/lib/kitchen/direct";
import { canDuplicate, editKitchen, type KitchenEdit } from "@/lib/kitchen/edit";
import { copyTimes, editKitchenAll, runEdits, sameCabinets } from "@/lib/kitchen/edit-many";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { DIRECT_LABELS } from "@/lib/kitchen/labels";
import { frontMaterial, hasFront, paintFronts, sameFinish, setHandles } from "@/lib/kitchen/paint";
import { whyRefused } from "@/lib/kitchen/refusals";
import { findUnit, isFillerItem, kitchenRuns, unitEnd, type Unit } from "@/lib/kitchen/units";
import { liftLimits, MIN_OVER_WORKTOP_MM, upperRowOf, worktopTop } from "@/lib/kitchen/upper-row";
import { distanceMm, snapPoint, unitsIn, wallSnapLines, wallView } from "@/lib/kitchen/wall-view";
import { KITCHEN_TEMPLATES } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const makeId = idFactory();
const room = kitchenRoom(5200, 4200);
const ctx = roomContext(room);
const KITCHENS = KITCHEN_TEMPLATES.map((t) => {
  const f = fitTemplateToRoom(t, room, { makeId });
  if (!f.ok) throw new Error(f.reason);
  return [t.id, f.layout] as const;
});
const L_KITCHEN = KITCHENS.find(([id]) => id.startsWith("l-"))![1];
const runsOf = (layout: LayoutDocument) => kitchenRuns(ctx, layout);
const unitOf = (layout: LayoutDocument, id: string) => findUnit(runsOf(layout), id)!;
const uppersOf = (layout: LayoutDocument) => runsOf(layout).filter((r) => r.level === "upper").flatMap((r) => r.units);

/** The result of an edit is a valid kitchen, or the edit was refused with a reason and nothing changed. */
function checked(layout: LayoutDocument, edit: KitchenEdit): LayoutDocument | null {
  const before = JSON.stringify(layout);
  const result = editKitchen(ctx, layout, edit, makeId);
  expect(JSON.stringify(layout)).toBe(before);
  if (result) expect(validateLayout(ctx, result.layout)).toEqual([]);
  else expect(whyRefused(ctx, layout, edit)).toMatch(/\S/);
  return result?.layout ?? null;
}

describe.each(KITCHENS)("direct changes of %s", (_, layout) => {
  it("pulls either edge of every cabinet to the exact width", () => {
    let done = 0;
    for (const run of runsOf(layout))
      for (const unit of run.units)
        for (const edge of pullableEdges(run, unit, layout))
          for (const by of [-50, 50]) {
            const widthMm = unit.widthMm + by;
            const next = checked(layout, { type: "resize", id: unit.id, widthMm, edge });
            if (!next) continue;
            done++;
            expect(unitOf(next, unit.id).unit.widthMm).toBe(widthMm);
          }
    expect(done).toBeGreaterThan(8);
  });

  it("moves every cabinet to every place of its row", () => {
    let done = 0;
    for (const run of runsOf(layout))
      run.units.forEach((unit, from) =>
        run.units.forEach((_, toIndex) => {
          if (toIndex === from) return;
          const next = checked(layout, { type: "move", id: unit.id, toIndex });
          if (!next) return;
          done++;
          const row = unitOf(next, unit.id);
          expect(row.index).toBe(toIndex);
          expect(row.run.units.map((u) => u.widthMm).sort()).toEqual(run.units.map((u) => u.widthMm).sort());
        }),
      );
    expect(done).toBeGreaterThan(2);
  });

  it("copies up to four times and says how many fit", () => {
    let some = 0;
    for (const unit of runsOf(layout).flatMap((r) => r.units).filter((u) => canDuplicate(u))) {
      const copies = copyTimes(ctx, layout, [unit.id], 4, makeId);
      if (!copies) continue;
      some++;
      expect(copies.added).toBeLessThanOrEqual(4);
      expect(copies.ids).toHaveLength(copies.added);
      expect(validateLayout(ctx, copies.layout)).toEqual([]);
      for (const id of copies.ids) expect(unitOf(copies.layout, id).unit.widthMm).toBeGreaterThanOrEqual(Math.min(300, ...(unit.widths ?? [])));
      if (copies.added < 4) expect(copyTimes(ctx, layout, [unit.id], copies.added + 1, makeId)!.added).toBe(copies.added);
    }
    expect(some).toBeGreaterThan(0);
  });

  it("applies a batch as a whole or not at all", () => {
    // Some cards are not made with four drawers.
    const drawers = runsOf(layout).flatMap((r) => r.units).filter((u) => u.kind === "drawer" && editKitchen(ctx, layout, { type: "count", id: u.id, count: 4 }, makeId));
    if (drawers.length === 0) return;
    const count = (n: number): KitchenEdit[] => drawers.map((u) => ({ type: "count", id: u.id, count: n }));
    const next = editKitchenAll(ctx, layout, count(4), makeId)!.layout;
    for (const u of drawers) expect(next.cabinets.find((c) => c.id === u.id)!.config.sections[0].drawerCount).toBe(4);
    const first = runsOf(layout)[0].units[0];
    expect(editKitchenAll(ctx, layout, [...count(4), { type: "resize", id: first.id, widthMm: 5000 }], makeId)).toBeNull();
    expect(editKitchenAll(ctx, layout, [], makeId)!.layout).toBe(layout);
  });

  it("moves the whole upper row up and down, within the ceiling and the worktop", () => {
    const [one] = uppersOf(layout);
    if (!one) return;
    const [min, max] = liftLimits(ctx, layout, one.id);
    const now = layout.cabinets.find((c) => c.id === one.id)!.placement.elevationMm;
    const row = upperRowOf(layout, one.id).filter((c) => !isFillerItem(c)).map((c) => c.id);
    const next = checked(layout, { type: "lift", id: one.id, elevationMm: now + 60 })!;
    for (const id of row) expect(next.cabinets.find((c) => c.id === id)!.placement.elevationMm).toBe(now + 60);
    for (const c of next.cabinets.filter((c) => isFillerItem(c) && c.config.type === "wall_filler")) expect(c.placement.elevationMm).toBe(now + 60);
    expect(min).toBe(worktopTop(layout) + MIN_OVER_WORKTOP_MM);
    for (const [elevationMm, reason] of [[min - 10, DIRECT_LABELS.tooLow(MIN_OVER_WORKTOP_MM)], [max + 10, DIRECT_LABELS.ceiling]] as const) {
      expect(checked(layout, { type: "lift", id: one.id, elevationMm })).toBeNull();
      expect(whyRefused(ctx, layout, { type: "lift", id: one.id, elevationMm })).toBe(reason);
    }
    // The hood moves under the raised row: the uppers around it stay as high as the rest.
    const hob = runsOf(next).flatMap((r) => r.units).find((u) => u.kind === "hob");
    const at = hob && unitOf(next, hob.id);
    for (const toIndex of at ? [at.index - 1, at.index + 1] : []) {
      const moved = checked(next, { type: "move", id: hob!.id, toIndex });
      if (moved) expect(new Set(moved.cabinets.filter((c) => c.config.type.startsWith("wall_")).map((c) => c.placement.elevationMm))).toEqual(new Set([now + 60]));
    }
  });

  it("paints one front, all of the same finish, and the whole kitchen", () => {
    const whole = layout.cabinets.filter(hasFront).map((c) => c.id);
    const plain = new Set(layout.cabinets.filter(hasFront).map((c) => frontMaterial(layout, c))).size === 1;
    const a = layout.cabinets.find(hasFront)!;
    const b = layout.cabinets.find((c) => c.id !== a.id && sameFinish(layout, a.id).includes(c.id))!;
    const material = (l: LayoutDocument, id: string) => frontMaterial(l, l.cabinets.find((c) => c.id === id)!);
    const all = sameFinish(layout, a.id);
    if (plain) expect(all).toEqual(whole);
    else expect(all.length).toBeLessThan(whole.length);
    const one = paintFronts(layout, [a.id], "preview:first");
    expect([material(one, a.id), material(one, b.id)]).toEqual(["preview:first", material(layout, b.id)]);
    expect(sameFinish(one, a.id)).toEqual([a.id]);
    expect(sameFinish(one, b.id)).toHaveLength(all.length - 1);
    const rest = paintFronts(one, sameFinish(one, b.id), "preview:second");
    expect([material(rest, a.id), material(rest, b.id)]).toEqual(["preview:first", "preview:second"]);
    expect(rest.materialDefaults?.front).toBe(layout.materialDefaults?.front);
    const painted = paintFronts(layout, whole, "preview:sage");
    expect(painted.materialDefaults?.front).toBe("preview:sage");
    expect(paintFronts(painted, [a.id], "preview:sage")).toBe(painted);
    expect(validateLayout(ctx, rest)).toEqual([]);
  });
});

describe("pulling an edge", () => {
  it("keeps the edge under the pointer next to an appliance that cannot change", () => {
    const run = runsOf(L_KITCHEN).find((r) => r.units.some((u) => u.kind === "dishwasher"))!;
    const at = run.units.findIndex((u) => u.kind === "dishwasher") - 1;
    const unit = run.units[at];
    for (const by of [-100, -50]) {
      const next = unitOf(checked(L_KITCHEN, { type: "resize", id: unit.id, widthMm: unit.widthMm + by, edge: "right" })!, unit.id);
      expect(next.unit.s).toBe(unit.s);
      expect(unitEnd(next.unit)).toBe(unitEnd(unit) + by);
      expect(next.run.units[at + 1].s).toBe(unitEnd(next.unit));
      expect(next.run.units[at + 1].widthMm).toBe(run.units[at + 1].widthMm);
    }
  });

  const row = KITCHENS.find(([id]) => id.startsWith("rresht"))![1];
  const free = (u: Unit) => u.kind === "drawer" || u.kind === "door";

  it("keeps the other side where it is and gives the space to the neighbour", () => {
    for (const run of runsOf(row).filter((r) => r.level === "base"))
      for (const [i, unit] of run.units.entries()) {
        const right = run.units[i + 1];
        if (!free(unit) || !right || Math.abs(unitEnd(unit) - right.s) > 3) continue;
        const next = checked(row, { type: "resize", id: unit.id, widthMm: unit.widthMm - 50, edge: "right" })!;
        expect(unitOf(next, unit.id).unit.s).toBe(unit.s);
        expect(unitOf(next, right.id).unit.s).toBe(right.s - 50);
      }
  });

  it("goes in steps of 50 mm, takes an exact number and says why it stops", () => {
    const unit = runsOf(row).flatMap((r) => r.units).find((u) => u.kind === "drawer")!;
    const drag: Drag = { kind: "width", id: unit.id, edge: "right" };
    expect(planDrag(ctx, row, drag, 20).edits).toEqual([]);
    expect(planDrag(ctx, row, drag, -70)).toMatchObject({ valueMm: unit.widthMm - 50, edits: [{ type: "resize", edge: "right" }] });
    expect(planDrag(ctx, row, { ...drag, edge: "left" }, -70).valueMm).toBe(unit.widthMm + 50);
    const exact = runPlan(ctx, row, drag, planValue(ctx, row, drag, unit.widthMm - 35), makeId);
    expect(unitOf(exact.layout!, unit.id).unit.widthMm).toBe(unit.widthMm - 35);
    const [min, max] = widthLimits(unit.kind);
    expect(runPlan(ctx, row, drag, planDrag(ctx, row, drag, 3000), makeId)).toEqual({ layout: null, ids: [unit.id], reason: DIRECT_LABELS.tooWide(max) });
    expect(runPlan(ctx, row, drag, planDrag(ctx, row, drag, -3000), makeId).reason).toBe(DIRECT_LABELS.tooNarrow(min));
  });

  it("offers only the free side of a corner cabinet and none for fixed widths", () => {
    const runs = runsOf(L_KITCHEN);
    for (const run of runs)
      for (const unit of run.units) {
        const edges = pullableEdges(run, unit, L_KITCHEN);
        if (unit.kind === "corner") expect(edges).toHaveLength(1);
        if (unit.kind === "dishwasher" || unit.kind === "fridge") expect(edges).toEqual([]);
      }
  });

  it("reads typed sizes in centimetres", () => {
    expect(["60", "62,5", "62.5", "600", "1200", "", "abc", "0", "-5"].map(parseSize)).toEqual([600, 625, 625, 600, 1200, null, null, null, null]);
  });
});

describe("dragging along the row", () => {
  it("passes a neighbour at its middle, lands beside it and moves a group together", () => {
    const run = runsOf(L_KITCHEN).filter((r) => r.level === "base").sort((a, b) => b.units.length - a.units.length)[0];
    const i = run.units.findIndex((u, k) => u.kind !== "corner" && run.units[k + 1] && run.units[k + 1].kind !== "corner" && checked(L_KITCHEN, { type: "move", id: u.id, toIndex: k + 1 }));
    const [unit, next] = [run.units[i], run.units[i + 1]];
    const drag: Drag = { kind: "move", id: unit.id, ids: [unit.id] };
    expect(planDrag(ctx, L_KITCHEN, drag, next.widthMm / 2 - 10).edits).toEqual([]);
    const plan = planDrag(ctx, L_KITCHEN, drag, next.s - unitEnd(unit) + next.widthMm / 2 + 10);
    expect(plan.edits).toMatchObject([{ type: "move", toIndex: i + 1 }]);
    const moved = runPlan(ctx, L_KITCHEN, drag, plan, makeId).layout!;
    expect(landingOf(ctx, moved, unit.id)?.text).toMatch(/^ngjitur me /);

    let groups = 0;
    for (const r of runsOf(L_KITCHEN))
      for (let k = 0; k + 2 < r.units.length; k++) {
        const ids = [r.units[k].id, r.units[k + 1].id];
        const back = checked(L_KITCHEN, { type: "move", id: ids[0], ids, toIndex: k + 1 });
        if (!back) continue;
        groups++;
        expect(unitOf(back, ids[0]).index).toBe(k + 1);
        expect(unitOf(back, ids[1]).index).toBe(k + 2);
      }
    expect(groups).toBeGreaterThan(0);
  });

  it("takes the chosen cabinets of both rows of the wall along, and leaves other walls alone", () => {
    const rows = runsOf(L_KITCHEN).filter((r) => r.frame.wallId === room.walls[0].id);
    const elsewhere = runsOf(L_KITCHEN).find((r) => r.frame.wallId !== room.walls[0].id)!.units[0];
    const [base, upper] = (["base", "upper"] as const).map((level) => rows.find((r) => r.level === level)!);
    const lead = base.units.find((u) => u.kind === "door")!;
    const above = upper.units[upper.units.length - 2];
    const drag: Drag = { kind: "move", id: lead.id, ids: [lead.id, above.id, elsewhere.id] };
    expect(draggedRows(runsOf(L_KITCHEN), drag).map((r) => r.units.map((u) => u.id))).toEqual([[lead.id], [above.id]]);
    const plan = planDrag(ctx, L_KITCHEN, drag, -700);
    expect(plan.edits).toMatchObject([{ type: "move", ids: [lead.id], uppers: { ids: [above.id] } }]);
    const moved = runPlan(ctx, L_KITCHEN, drag, plan, makeId).layout!;
    for (const [id, run] of [[lead.id, base], [above.id, upper]] as const) expect(unitOf(moved, id).index).toBeLessThan(run.units.findIndex((u) => u.id === id));
    expect(validateLayout(ctx, moved)).toEqual([]);
  });

  it("says that the row ends here", () => {
    const { units } = runsOf(L_KITCHEN).find((r) => r.level === "base" && r.units[0].kind !== "corner")!;
    const edit: KitchenEdit = { type: "move", id: units[0].id, toIndex: -1 };
    expect(checked(L_KITCHEN, edit)).toBeNull();
    expect(whyRefused(ctx, L_KITCHEN, edit)).toBe(DIRECT_LABELS.rowEnd);
  });

  it("copies to the place where the cabinet is dropped", () => {
    const run = runsOf(L_KITCHEN).find((r) => r.level === "base" && r.units.some((u) => u.kind === "drawer"))!;
    const unit = run.units.find((u) => u.kind === "drawer")!;
    const drag: Drag = { kind: "copy", id: unit.id, ids: [unit.id] };
    const plan = planDrag(ctx, L_KITCHEN, drag, unit.widthMm);
    const outcome = runPlan(ctx, L_KITCHEN, drag, plan, makeId);
    expect(outcome.reason ?? outcome.ids).toEqual(outcome.layout ? [expect.any(String)] : expect.any(String));
    if (outcome.layout) expect(unitOf(outcome.layout, unit.id)).toBeTruthy();
  });

  it.each(["base_corner", "wall_corner"])("never moves the corner cabinet, nor another one into its corner: %s", (type) => {
    const corner = L_KITCHEN.cabinets.find((c) => c.config.type === type)!;
    const { run, index } = unitOf(L_KITCHEN, corner.id);
    const beside = index === 0 ? 1 : index - 1;
    const edit: KitchenEdit = { type: "move", id: corner.id, toIndex: beside };
    expect(checked(L_KITCHEN, edit)).toBeNull();
    expect(whyRefused(ctx, L_KITCHEN, edit)).toBe(DIRECT_LABELS.corner);
    expect(checked(L_KITCHEN, { type: "move", id: run.units[beside].id, toIndex: index })).toBeNull();
  });
});

describe("the hob together with the cabinets beside its hood", () => {
  const cases = [[5200, 4200], [4300, 3600], [6000, 4500]].flatMap(([w, d]) =>
    KITCHEN_TEMPLATES.flatMap((t) => {
      const r = kitchenRoom(w, d);
      const there = roomContext(r);
      const fit = fitTemplateToRoom(t, r, { makeId });
      if (!fit.ok) return [];
      const runs = kitchenRuns(there, fit.layout);
      const base = runs.find((run) => run.units.some((u) => u.kind === "hob"));
      const upper = base && runs.find((run) => run.level === "upper" && run.frame.wallId === base.frame.wallId);
      const hob = base?.units.find((u) => u.kind === "hob");
      const near = hob && upper?.units.some((u) => Math.abs(unitEnd(u) - hob.s) < 50 || Math.abs(u.s - unitEnd(hob)) < 50);
      return base && upper && near ? [{ name: `${t.id} in ${w / 10} × ${d / 10} cm`, there, layout: fit.layout, base, upper }] : [];
    }),
  );
  it("has kitchens to try", () => expect(cases.length).toBeGreaterThan(5));

  it.each(cases)("moves wherever the hob alone can: $name", ({ there, layout, base, upper }) => {
    const at = base.units.findIndex((u) => u.kind === "hob");
    const hob = base.units[at];
    const beside = upper.units.filter((u) => Math.abs(unitEnd(u) - hob.s) < 50 || Math.abs(u.s - unitEnd(hob)) < 50);
    expect(beside.length).toBeGreaterThan(0);
    const painted = paintFronts(layout, upper.units.map((u) => u.id), "preview:own");
    const end = Math.max(...[...base.units, ...upper.units].map(unitEnd));
    let moved = 0;
    for (const by of [-1, 1])
      for (const lower of [[hob], base.units.slice(at, at + 2), base.units.slice(at - 1, at + 1)]) {
        const row = { run: base, id: lower[0].id, ids: lower.map((u) => u.id), toIndex: base.units.indexOf(lower[0]) + by };
        const above = { run: upper, id: beside[0].id, ids: beside.map((u) => u.id), toIndex: upper.units.indexOf(beside[0]) + by };
        if (!runEdits(there, painted, moveEdits([row]), makeId).result) continue;
        const { result, reason } = runEdits(there, painted, moveEdits([row, above]), makeId);
        expect(reason).toBeNull();
        moved++;
        const runs = kitchenRuns(there, result!.layout);
        expect(validateLayout(there, result!.layout)).toEqual([]);
        expect(findUnit(runs, lower[0].id)!.index).toBe(row.toIndex);
        // The uppers never jump past the end of the rows and keep their colour, also when they had to be hung anew.
        const hanging = runs.find((r) => r.level === "upper" && r.frame.wallId === upper.frame.wallId)!.units;
        expect(unitEnd(hanging[hanging.length - 1])).toBeLessThanOrEqual(end + 3);
        const cabinets = hanging.map((u) => result!.layout.cabinets.find((c) => c.id === u.id)!);
        for (const c of cabinets.filter(hasFront)) expect(frontMaterial(result!.layout, c)).toBe("preview:own");
      }
    expect(moved).toBeGreaterThan(0);
  });

  it("keeps the same cabinets when they fit on the other side of the hood", () => {
    const run = (level: string) => runsOf(L_KITCHEN).find((r) => r.level === level && r.frame.wallId === runsOf(L_KITCHEN).find((x) => x.units.some((u) => u.kind === "hob"))!.frame.wallId)!;
    const [base, upper] = [run("base"), run("upper")];
    const hob = base.units.findIndex((u) => u.kind === "hob");
    const next = upper.units.findIndex((u) => u.s >= unitEnd(base.units[hob]) - 3);
    expect(upper.units[next].widthMm).toBe(base.units[hob + 1].widthMm);
    const rows = [{ run: base, id: base.units[hob].id, ids: [base.units[hob].id], toIndex: hob + 1 }, { run: upper, id: upper.units[next].id, ids: [upper.units[next].id], toIndex: next + 1 }];
    const layout = runEdits(ctx, L_KITCHEN, moveEdits(rows), makeId).result!.layout;
    expect(unitOf(layout, upper.units[next].id).unit).toMatchObject({ s: base.units[hob].s, widthMm: upper.units[next].widthMm });
    for (const u of upper.units.filter((_, i) => i !== next)) expect(unitOf(layout, u.id).unit).toEqual(u);
  });

  it("is refused as a whole when a chosen upper that is not beside the hood cannot go", () => {
    const row = KITCHENS.find(([id]) => id.startsWith("rresht"))![1];
    const [base, upper] = (["base", "upper"] as const).map((level) => runsOf(row).find((r) => r.level === level)!);
    const at = base.units.findIndex((u) => u.kind === "hob");
    const hob = { run: base, id: base.units[at].id, ids: [base.units[at].id], toIndex: at - 1 };
    const first = { run: upper, id: upper.units[0].id, ids: [upper.units[0].id], toIndex: -1 };
    expect(runEdits(ctx, row, moveEdits([hob]), makeId).result).not.toBeNull();
    expect(runEdits(ctx, row, moveEdits([hob, first]), makeId)).toMatchObject({ result: null, reason: DIRECT_LABELS.rowEnd });
  });

  it("is still refused as a whole when only the uppers cannot go", () => {
    const wall = runsOf(L_KITCHEN).filter((r) => r.frame.wallId === room.walls[0].id);
    const [base, upper] = (["base", "upper"] as const).map((level) => wall.find((r) => r.level === level)!);
    const at = base.units.findIndex((u, i) => runEdits(ctx, L_KITCHEN, [{ type: "move", id: u.id, toIndex: i - 1 }], makeId).result);
    const edits = moveEdits([{ run: base, id: base.units[at].id, ids: [base.units[at].id], toIndex: at - 1 }, { run: upper, id: upper.units[0].id, ids: [upper.units[0].id], toIndex: -1 }]);
    expect(edits).toHaveLength(1);
    expect(runEdits(ctx, L_KITCHEN, edits, makeId)).toMatchObject({ result: null, reason: DIRECT_LABELS.rowEnd });
  });
});

describe("changing all alike", () => {
  it("finds cabinets of the same type and width and gives them one handle", () => {
    const cabinet = L_KITCHEN.cabinets.find((c) => c.config.type === "base_drawer")!;
    const ids = sameCabinets(L_KITCHEN, cabinet.id);
    expect(ids).toContain(cabinet.id);
    const next = setHandles(L_KITCHEN, ids, "steel");
    for (const c of next.cabinets) expect(c.config.colors.handle === "#b8bbbe").toBe(ids.includes(c.id));
    expect(validateLayout(ctx, next)).toEqual([]);
    expect(setHandles(next, ids, "steel")).toBe(next);
  });
});

describe("the height of the upper row", () => {
  it("is refused as a whole when one wall has no room for it", () => {
    const { openings } = room;
    const high = kitchenRoom(5200, 4200, { openings: [...openings, { ...openings[0], id: makeId(), wallId: room.walls[1].id, offsetMm: 1500, widthMm: 600, heightMm: 200, sillHeightMm: 2300 }] });
    const there = roomContext(high);
    const fit = fitTemplateToRoom(KITCHEN_TEMPLATES.find((t) => t.shape === "l")!, high, { makeId });
    if (!fit.ok) throw new Error(fit.reason);
    const uppers = kitchenRuns(there, fit.layout).filter((r) => r.level === "upper");
    expect(new Set(uppers.map((r) => r.frame.wallId)).size).toBe(2);
    const now = fit.layout.cabinets.find((c) => c.id === uppers[0].units[0].id)!.placement.elevationMm;
    for (const run of uppers) {
      const lift = (elevationMm: number): KitchenEdit => ({ type: "lift", id: run.units[0].id, elevationMm });
      expect(editKitchen(there, fit.layout, lift(now + 50), makeId)).not.toBeNull();
      expect(editKitchen(there, fit.layout, lift(now + 300), makeId)).toBeNull();
      expect(whyRefused(there, fit.layout, lift(now + 300))).toBe(DIRECT_LABELS.noHeight);
    }
  });
});

describe("measuring", () => {
  const runs = runsOf(L_KITCHEN);
  const wall = runs.filter((r) => r.frame.wallId === room.walls[0].id);
  const view = wallView(ctx, L_KITCHEN, wall, wall[0].frame);
  const lines = wallSnapLines(L_KITCHEN, view);

  it("snaps to cabinets, the ends of the wall, openings and the ceiling", () => {
    const [window] = view.openings;
    const unit = view.units.find((u) => u.unit.kind !== "filler")!.unit;
    for (const x of [0, 5200, unit.s, unit.s + unit.widthMm, window.s, window.s + window.widthMm]) expect(snapPoint({ x: x + 12, y: 1234 }, { ...lines, xs: lines.xs.filter((v) => v === x) }, 40)).toMatchObject({ x, onX: true });
    for (const y of [0, 2600, 1000, 2200, worktopTop(L_KITCHEN)]) expect(lines.ys).toContain(y);
    expect(snapPoint({ x: 10, y: 2590 }, lines, 40)).toEqual({ x: 0, y: 2600, onX: true, onY: true });
    expect(snapPoint({ x: 10, y: 2590 }, lines, 5)).toEqual({ x: 10, y: 2590, onX: false, onY: false });
    expect(distanceMm({ x: 0, y: 0 }, { x: 300, y: 400 })).toBe(500);
  });

  it("picks up the cabinets a selection box touches", () => {
    expect(unitsIn(view, { x: -100, y: -100 }, { x: 6000, y: 3000 }).sort()).toEqual(wall.flatMap((r) => r.units.map((u) => u.id)).sort());
    const base = wall.find((r) => r.level === "base")!.units[0];
    expect(unitsIn(view, { x: base.s + 20, y: 300 }, { x: base.s + 40, y: 200 })).toEqual([base.id]);
  });
});
