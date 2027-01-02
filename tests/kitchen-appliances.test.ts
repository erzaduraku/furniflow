import { describe, expect, it } from "vitest";

import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { fitsCabinetNiche, newRoomObject, objectsOf } from "@/features/furniture/layout/objects";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { kindOf } from "@/lib/kitchen/cabinets";
import { editKitchen, type KitchenEdit } from "@/lib/kitchen/edit";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { alternatives, hostedAppliances, missingAppliances, withAppliances } from "@/lib/kitchen/fittings";
import { kitchenSignature } from "@/lib/kitchen/signature";
import { KITCHEN_TEMPLATES, templateById } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(5200, 4200);
const ctx = roomContext(room);
const makeId = idFactory();
const built = (id: string): LayoutDocument => {
  const f = fitTemplateToRoom(templateById(id)!, room, { makeId });
  if (!f.ok) throw new Error(f.reason);
  return f.layout;
};
const cabinetWith = (layout: LayoutDocument, model: string) => layout.cabinets.find((c) => hostedAppliances(layout).get(c.id)?.includes(model))!;
const edit = (layout: LayoutDocument, e: KitchenEdit) => editKitchen(ctx, layout, e, makeId)?.layout ?? null;

describe("appliances of the cabinets", () => {
  it.each(KITCHEN_TEMPLATES.map((t) => [t.id, t] as const))("fill every niche of %s", (_, t) => {
    const f = fitTemplateToRoom(t, room, { makeId });
    if (!f.ok) throw new Error(f.reason);
    for (const c of f.layout.cabinets) {
      const niches = c.config.sections.filter((s) => s.front === "niche").length;
      expect(objectsOf(f.layout).filter((o) => fitsCabinetNiche(o, c)), c.name).toHaveLength(niches);
    }
  });

  it("put a sink in its cabinet also under a window, as every ready-made kitchen plans it", () => {
    for (const id of ["l-arra-bardhe", "rresht-vogel-lis", "u-arra"]) {
      const layout = built(id);
      const sink = layout.cabinets.find((c) => c.config.type === "base_sink")!;
      expect(hostedAppliances(layout).get(sink.id), id).toEqual(["lavaman-rubinet"]);
      expect(validateLayout(ctx, layout)).toEqual([]);
    }
  });

  it("move with their tower and go with it", () => {
    const layout = built("rresht-kolona-antracit");
    const tower = cabinetWith(layout, "mikrovale-60");
    expect(hostedAppliances(layout).get(tower.id)).toEqual(["furre-60", "mikrovale-60"]);
    const hob = layout.cabinets.find((c) => kindOf(c.config) === "cooktop")!;
    const narrower = edit(layout, { type: "resize", id: hob.id, widthMm: 600 })!;
    const moved = narrower.cabinets.find((c) => c.id === tower.id)!;
    expect(objectsOf(narrower).filter((o) => fitsCabinetNiche(o, moved))).toHaveLength(2);
    expect(objectsOf(edit(layout, { type: "remove", id: tower.id })!).some((o) => o.catalogId === "mikrovale-60")).toBe(false);
  });

  it("can be changed for another model, which stays through later changes", () => {
    const layout = built("rresht-kolona-antracit");
    const tower = cabinetWith(layout, "furre-60");
    const black = edit(layout, { type: "appliance", id: tower.id, from: "furre-60", to: "furre-zeze-60" })!;
    expect(hostedAppliances(black).get(tower.id)).toEqual(["furre-zeze-60", "mikrovale-60"]);
    expect(validateLayout(ctx, black)).toEqual([]);
    const byId = (l: LayoutDocument) => [...l.cabinets].sort((x, y) => x.id.localeCompare(y.id));
    expect(byId(black)).toEqual(byId(layout));
    expect(kitchenSignature(black)).not.toBe(kitchenSignature(layout));
    const hob = cabinetWith(black, "pllake-gatimi-60");
    const later = edit(black, { type: "resize", id: hob.id, widthMm: 900 })!;
    expect(hostedAppliances(later).get(tower.id)).toContain("furre-zeze-60");
  });

  it("gives up a model that is wider than its cabinet got", () => {
    const layout = built("rresht-kolona-antracit");
    const hob = cabinetWith(layout, "pllake-gatimi-60");
    const wide = edit(layout, { type: "appliance", id: hob.id, from: "pllake-gatimi-60", to: "induksion-80" })!;
    expect(hostedAppliances(wide).get(hob.id)).toContain("induksion-80");
    expect(hostedAppliances(edit(wide, { type: "resize", id: hob.id, widthMm: 600 })!).get(hob.id)).toContain("pllake-gatimi-60");
  });

  it("hangs the upper cabinets anew around a wider hood", () => {
    const layout = built("rresht-kolona-antracit");
    const hob = cabinetWith(layout, "aspirator-60");
    const wide = edit(layout, { type: "resize", id: hob.id, widthMm: 900 })!;
    const next = edit(wide, { type: "appliance", id: hob.id, from: "aspirator-60", to: "aspirator-90" })!;
    expect(hostedAppliances(next).get(hob.id)).toContain("aspirator-90");
    expect(validateLayout(ctx, next)).toEqual([]);
  });

  it("can be added to a kitchen that was saved without them", () => {
    const layout = built("rresht-kolona-antracit");
    const tower = cabinetWith(layout, "furre-60");
    const old = { ...layout, objects: objectsOf(layout).filter((o) => !["furre-60", "mikrovale-60"].includes(o.catalogId)) };
    expect(missingAppliances(ctx, tower, [])).toEqual(["furre-60", "mikrovale-60"]);
    const one = edit(old, { type: "appliance", id: tower.id, from: null, to: "furre-zeze-60" })!;
    const both = edit(one, { type: "appliance", id: tower.id, from: null, to: "mikrovale-60" })!;
    expect(hostedAppliances(both).get(tower.id)).toEqual(["furre-zeze-60", "mikrovale-60"]);
    expect(missingAppliances(ctx, tower, hostedAppliances(both).get(tower.id)!)).toEqual([]);
  });

  it("take a free niche when the best one is taken, two ovens included", () => {
    const layout = built("rresht-kolona-antracit");
    const tower = cabinetWith(layout, "furre-60");
    const [low, , , top] = tower.config.sections;
    const niche = (height: number) => ({ ...tower.config.sections[1], height });
    const withNiches = (...heights: number[]) => {
      const config = { ...tower.config, component: undefined, sections: [low, ...heights.map(niche), top] };
      return { ...layout, objects: objectsOf(layout).filter((o) => !["furre-60", "mikrovale-60"].includes(o.catalogId)), cabinets: layout.cabinets.map((c) => (c.id === tower.id ? { ...c, config } : c)) };
    };
    const filled = (l: LayoutDocument, ids: string[]) => withAppliances(ctx, l, l, makeId, new Map([...hostedAppliances(l), [tower.id, ids]]));
    expect(hostedAppliances(filled(withNiches(595, 450), ["mikrovale-60", "makine-kafeje-45"])).get(tower.id)).toHaveLength(2);
    expect(hostedAppliances(filled(withNiches(595, 595), ["furre-60", "furre-60"])).get(tower.id)).toHaveLength(2);
  });

  it("leave a thing that stands in a tall cabinet without a niche alone", () => {
    const layout = built("rresht-arra");
    const store = layout.cabinets.find((c) => c.config.type === "tall_storage")!;
    const thing = { ...newRoomObject("mikrovale-60", makeId(), "Mikrovalë", 2600, { ...store.placement, elevationMm: 1000 })!, allowOverlap: true };
    const before = { ...layout, objects: [...objectsOf(layout), thing] };
    expect(hostedAppliances(before).get(store.id)).toBeUndefined();
    const hob = cabinetWith(before, "pllake-gatimi-60");
    expect(objectsOf(edit(before, { type: "appliance", id: hob.id, from: "pllake-gatimi-60", to: "induksion-60" })!)).toContainEqual(thing);
  });

  it("offers only models that fit, and refuses the others", () => {
    expect(alternatives("pllake-gatimi-60", 600)).toEqual(["pllake-gatimi-60", "induksion-60"]);
    expect(alternatives("lavaman-rubinet", 600)).not.toContain("lavaman-2");
    expect(alternatives("lavaman-rubinet", 900)).toContain("lavaman-2");
    const layout = built("rresht-kolona-antracit");
    const tower = cabinetWith(layout, "furre-60");
    expect(edit(layout, { type: "appliance", id: tower.id, from: "furre-60", to: "makine-kafeje-45" })).toBeNull();
  });
});
