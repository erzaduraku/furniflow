import { describe, expect, it } from "vitest";

import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { objectsOf } from "@/features/furniture/layout/objects";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { kindOf } from "@/lib/kitchen/cabinets";
import { kitchenSummary } from "@/lib/kitchen/summary";
import { gapsOf, kitchenRuns } from "@/lib/kitchen/units";
import { chooseWidths, gapIsMakeable } from "@/lib/kitchen/widths";
import { KITCHEN_TEMPLATES, templateById } from "@/lib/templates";
import { mod } from "@/lib/templates/modules";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const ROOMS = {
  small: kitchenRoom(3200, 2450),
  medium: kitchenRoom(4200, 3600, { sill: 900 }),
  large: kitchenRoom(5200, 4200),
};

const fit = (id: string, room = ROOMS.medium, options = {}) => fitTemplateToRoom(templateById(id)!, room, { makeId: idFactory(), ...options });
const layoutOf = (id: string, room = ROOMS.medium, options = {}): LayoutDocument => {
  const f = fit(id, room, options);
  if (!f.ok) throw new Error(f.reason);
  return f.layout;
};

describe("fitTemplateToRoom", () => {
  for (const [name, room] of Object.entries(ROOMS)) {
    for (const t of KITCHEN_TEMPLATES) {
      it(`${t.id} in the ${name} room is a valid kitchen or says why not`, () => {
        const f = fit(t.id, room);
        if (!f.ok) {
          expect(f.reason).toMatch(/^Nuk hyn/);
          return;
        }
        const ctx = roomContext(room);
        expect(validateLayout(ctx, f.layout)).toEqual([]);
        const kinds = f.layout.cabinets.map((c) => kindOf(c.config));
        expect(kinds.filter((k) => k === "sink")).toHaveLength(1);
        expect(kinds.filter((k) => k === "fridge")).toHaveLength(1);
        expect(objectsOf(f.layout).some((o) => o.catalogId.startsWith("pllake"))).toBe(true);
        for (const run of kitchenRuns(ctx, f.layout).filter((r) => r.level === "base")) {
          for (const g of gapsOf(ctx, f.layout, run)) if (!g.open) expect(gapIsMakeable(g.to - g.from)).toBe(true);
        }
      });
    }
  }

  it("fits every template except the island into the small room", () => {
    expect(KITCHEN_TEMPLATES.filter((t) => fit(t.id, ROOMS.small).ok).map((t) => t.shape)).toEqual(["l", "row", "u"]);
    expect(fit("ishull-gjelber", ROOMS.small)).toEqual({ ok: false, reason: "Nuk hyn: ishulli kërkon 2.90 m gjerësi" });
  });

  it("gives the same kitchen for the same room", () => {
    expect(fit("l-arra-bardhe")).toEqual(fit("l-arra-bardhe"));
  });

  it("puts the sink at the water with the dishwasher beside it", () => {
    const ctx = roomContext(ROOMS.small);
    const run = kitchenRuns(ctx, layoutOf("l-arra-bardhe", ROOMS.small)).find((r) => r.units.some((u) => u.kind === "sink"))!;
    const at = run.units.findIndex((u) => u.kind === "sink");
    expect(run.units[at].s).toBeLessThanOrEqual(1600);
    expect(run.units[at].s + run.units[at].widthMm).toBeGreaterThanOrEqual(1600);
    expect([run.units[at - 1]?.kind, run.units[at + 1]?.kind]).toContain("dishwasher");
  });

  it("hangs nothing in front of the window", () => {
    const f = fit("rresht-bardhe", ROOMS.small);
    if (!f.ok) throw new Error(f.reason);
    for (const c of f.layout.cabinets.filter((c) => kindOf(c.config) === "upper" && c.placement.rotationDeg === 0)) {
      expect(c.placement.xMm + c.config.width <= 1000 || c.placement.xMm >= 2200).toBe(true);
    }
    expect(f.changes.some((c) => c.id === "uppers")).toBe(true);
  });

  it("lowers the base cabinets under a low window sill", () => {
    const base = layoutOf("rresht-bardhe").cabinets.find((c) => kindOf(c.config) === "sink")!;
    expect(base.config.height + 38).toBe(900);
  });

  it("uses the walls chosen for the fixed points", () => {
    const wallB = ROOMS.medium.walls[3].id;
    const layout = layoutOf("l-arra-bardhe", ROOMS.medium, { pins: { hob: wallB } });
    const run = kitchenRuns(roomContext(ROOMS.medium), layout).find((r) => r.units.some((u) => u.kind === "hob"))!;
    expect(run.frame.wallId).toBe(wallB);
  });

  it("explains changed widths with a way back", () => {
    const f = fit("rresht-bardhe", ROOMS.small);
    if (!f.ok) throw new Error(f.reason);
    const change = f.changes.find((c) => c.id.startsWith("width:"))!;
    expect(change.title).toMatch(/cm \(ishte \d+\)$/);
    expect(change.revert?.kind).toBe("width");
  });

  it("keeps tall units at the ends and the fridge away from the oven", () => {
    for (const room of [ROOMS.medium, ROOMS.large]) {
      const run = kitchenRuns(roomContext(room), layoutOf("ishull-gjelber", room)).find((r) => r.units.some((u) => u.kind === "fridge"))!;
      const ends = [run.units[0].kind, run.units[run.units.length - 1].kind].sort();
      expect(ends).toEqual(["fridge", "oven"]);
    }
  });

  it("counts what was filled", () => {
    const s = kitchenSummary(roomContext(ROOMS.small), layoutOf("l-arra-bardhe", ROOMS.small));
    expect(s).toMatchObject({ base: 6, tall: 1, uppers: 5, dishwashers: 1, hood: true, fillers: 0 });
    expect(s.worktopM).toBeCloseTo(4.45, 1);
  });
});

describe("chooseWidths", () => {
  it("fills the length completely when it can", () => {
    const c = chooseWidths([mod("drawer", 600), mod("sink"), mod("door", 600)], 2000)!;
    expect(c.widths.reduce((a, b) => a + b, 0)).toBe(2000);
  });
  it("leaves a filler of at least 30 mm or nothing", () => {
    for (let mm = 1500; mm < 1600; mm += 7) expect(gapIsMakeable(chooseWidths([mod("drawer"), mod("sink")], mm)!.leftoverMm)).toBe(true);
  });
  it("refuses a wall that is too short", () => {
    expect(chooseWidths([mod("sink"), mod("dishwasher")], 1100)).toBeNull();
  });
});
