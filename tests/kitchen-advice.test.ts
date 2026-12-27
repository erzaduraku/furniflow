import { describe, expect, it } from "vitest";

import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { withExposedSide } from "@/features/furniture/layout/exposed-sides";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { adviseKitchen } from "@/lib/kitchen/advise";
import { kindOf } from "@/lib/kitchen/cabinets";
import { editKitchen, type KitchenEdit } from "@/lib/kitchen/edit";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { kitchenRuns, type UnitKind } from "@/lib/kitchen/units";
import { KITCHEN_TEMPLATES, templateById } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const makeId = idFactory();
const small = kitchenRoom(3200, 2450);
const large = kitchenRoom(5200, 4200);

function kitchen(id: string, room = small) {
  const f = fitTemplateToRoom(templateById(id)!, room, { makeId });
  if (!f.ok) throw new Error(f.reason);
  return { ctx: roomContext(room), layout: f.layout };
}

const rowOf = (ctx: ReturnType<typeof roomContext>, layout: LayoutDocument, kind: UnitKind) => {
  const run = kitchenRuns(ctx, layout).find((r) => r.level === "base" && r.units.some((u) => u.kind === kind))!;
  return { run, index: run.units.findIndex((u) => u.kind === kind), unit: run.units.find((u) => u.kind === kind)! };
};
const edit = (ctx: ReturnType<typeof roomContext>, layout: LayoutDocument, e: KitchenEdit) => {
  const r = editKitchen(ctx, layout, e, makeId);
  if (!r) throw new Error(`edit refused: ${JSON.stringify(e)}`);
  expect(validateLayout(ctx, r.layout)).toEqual([]);
  return r;
};

describe("editKitchen", () => {
  it("makes neighbours narrower when a cabinet grows on a full wall", () => {
    const { ctx, layout } = kitchen("rresht-bardhe");
    const { unit } = rowOf(ctx, layout, "drawer");
    const next = edit(ctx, layout, { type: "resize", id: unit.id, widthMm: 500 }).layout;
    const row = rowOf(ctx, next, "drawer");
    expect(row.unit.widthMm).toBe(500);
    const last = row.run.units[row.run.units.length - 1];
    expect(last.s + last.widthMm).toBeLessThanOrEqual(3200);
  });

  it("moves the hood, hob and oven with their cabinet", () => {
    const { ctx, layout } = kitchen("rresht-bardhe", large);
    const { run, index, unit } = rowOf(ctx, layout, "hob");
    const next = edit(ctx, layout, { type: "move", id: unit.id, toIndex: index + 1 }).layout;
    const moved = rowOf(ctx, next, "hob").unit;
    expect(moved.s).toBe(run.units[index].s + run.units[index + 1].widthMm);
    for (const id of ["aspirator-60", "furre-60", "pllake-gatimi-60"]) expect(next.objects!.filter((o) => o.catalogId === id)).toHaveLength(1);
    expect(next.objects!.find((o) => o.catalogId === "aspirator-60")!.placement.xMm).toBe(moved.s);
  });

  it("changes the kind and the number of drawers", () => {
    const { ctx, layout } = kitchen("l-arra-bardhe");
    const { unit } = rowOf(ctx, layout, "drawer");
    const four = edit(ctx, layout, { type: "count", id: unit.id, count: 4 }).layout;
    expect(four.cabinets.find((c) => c.id === unit.id)!.config.sections[0].drawerCount).toBe(4);
    const open = edit(ctx, layout, { type: "kind", id: unit.id, kind: "open" }).layout;
    expect(kindOf(open.cabinets.find((c) => c.id === unit.id)!.config)).toBe("open");
  });

  it("duplicates beside the original and removes again", () => {
    const { ctx, layout } = kitchen("rresht-bardhe", large);
    const { unit } = rowOf(ctx, layout, "drawer");
    const copy = edit(ctx, layout, { type: "duplicate", id: unit.id });
    expect(copy.layout.cabinets.length).toBeGreaterThan(layout.cabinets.length);
    const back = edit(ctx, copy.layout, { type: "remove", id: copy.selectId! }).layout;
    expect(back.cabinets.some((c) => c.id === copy.selectId)).toBe(false);
  });

  it("refuses a width that has no room", () => {
    const { ctx, layout } = kitchen("l-arra-bardhe");
    const { unit } = rowOf(ctx, layout, "sink");
    expect(editKitchen(ctx, layout, { type: "resize", id: unit.id, widthMm: 2000 }, makeId)).toBeNull();
  });

  it("keeps a corner cabinet in its corner", () => {
    const { ctx, layout } = kitchen("u-antracit", large);
    const corner = rowOf(ctx, layout, "corner").run.units.filter((u) => u.kind === "corner")[1];
    const next = edit(ctx, layout, { type: "resize", id: corner.id, widthMm: 1000 }).layout;
    const now = rowOf(ctx, next, "corner").run.units.find((u) => u.id === corner.id)!;
    expect(now.s + now.widthMm).toBe(5200);
  });
});

describe("adviseKitchen", () => {
  it("has no warnings for the ready-made kitchens", () => {
    for (const room of [small, large]) {
      for (const t of KITCHEN_TEMPLATES) {
        const f = fitTemplateToRoom(t, room, { makeId });
        if (!f.ok) continue;
        const warnings = adviseKitchen(roomContext(room), f.layout, makeId).filter((a) => a.severity === "warning");
        expect(warnings.map((w) => `${t.id}: ${w.message}`)).toEqual([]);
      }
    }
  });

  it("only offers fixes that leave a valid kitchen without that problem", () => {
    const { ctx, layout } = kitchen("rresht-bardhe", large);
    const { run, unit } = rowOf(ctx, layout, "hob");
    const bad = edit(ctx, layout, { type: "move", id: unit.id, toIndex: run.units.length - 1 }).layout;
    const advice = adviseKitchen(ctx, bad, makeId).find((a) => a.id.startsWith("hob:"))!;
    expect(advice.severity).toBe("warning");
    expect(advice.fix).not.toBeNull();
    expect(validateLayout(ctx, advice.fix!)).toEqual([]);
    expect(adviseKitchen(ctx, advice.fix!, makeId).find((a) => a.id.startsWith("hob:"))!.severity).toBe("good");
  });

  it("brings the dishwasher back to the sink", () => {
    const { ctx, layout } = kitchen("rresht-bardhe", large);
    const { run, unit } = rowOf(ctx, layout, "dishwasher");
    const bad = edit(ctx, layout, { type: "move", id: unit.id, toIndex: run.units.length - 1 }).layout;
    const advice = adviseKitchen(ctx, bad, makeId).find((a) => a.id === "dishwasher")!;
    expect(advice.severity).toBe("warning");
    expect(adviseKitchen(ctx, advice.fix!, makeId).find((a) => a.id === "dishwasher")!.severity).toBe("good");
  });

  it("fills the gap a removed cabinet leaves", () => {
    const { ctx, layout } = kitchen("rresht-bardhe", large);
    const { unit } = rowOf(ctx, layout, "drawer");
    const bad = edit(ctx, layout, { type: "remove", id: unit.id }).layout;
    const gap = adviseKitchen(ctx, bad, makeId).find((a) => a.id.startsWith("gap:"))!;
    expect(gap.message).toBe("Mbetën 600 mm bosh te muri A.");
    expect(gap.fix).not.toBeNull();
    expect(adviseKitchen(ctx, gap.fix!, makeId).some((a) => a.id.startsWith("gap:"))).toBe(false);
  });

  it("warns about a fridge beside the oven", () => {
    const { ctx, layout } = kitchen("ishull-gjelber", large);
    const { run, unit } = rowOf(ctx, layout, "fridge");
    const bad = edit(ctx, layout, { type: "move", id: unit.id, toIndex: run.units.length - 2 }).layout;
    const advice = adviseKitchen(ctx, bad, makeId).find((a) => a.id.startsWith("fridge:"))!;
    expect(advice.severity).toBe("warning");
    expect(adviseKitchen(ctx, advice.fix!, makeId).some((a) => a.id.startsWith("fridge:"))).toBe(false);
  });

  it("suggests upper cabinets up to the ceiling once", () => {
    const { ctx, layout } = kitchen("l-arra-bardhe");
    const idea = adviseKitchen(ctx, layout, makeId).find((a) => a.id === "ceiling")!;
    expect(idea.severity).toBe("idea");
    expect(adviseKitchen(ctx, idea.fix!, makeId).some((a) => a.id === "ceiling")).toBe(false);
  });
});

describe("withExposedSide", () => {
  it("finds only the ends of a row, not cabinets between neighbours or against a wall", () => {
    const { ctx, layout } = kitchen("rresht-bardhe", large);
    const row = kitchenRuns(ctx, layout).find((r) => r.level === "base")!;
    const exposed = new Set(withExposedSide(ctx, layout).map((c) => c.id));
    const TALL = ["fridge", "oven", "tall"];
    const inner = row.units.slice(1, -1).filter((u, i) => !TALL.includes(row.units[i].kind) && !TALL.includes(row.units[i + 2].kind));
    expect(inner.length).toBeGreaterThan(0);
    expect(inner.filter((u) => u.kind !== "fridge" && exposed.has(u.id))).toEqual([]);
    expect(exposed.size).toBeGreaterThan(0);
  });
});
