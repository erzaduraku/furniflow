import { describe, expect, it } from "vitest";

import { categoryOf } from "@/features/furniture/layout/placement";
import { objectsOf } from "@/features/furniture/layout/objects";
import { kindOf } from "@/lib/kitchen/cabinets";
import { fitKitchen } from "@/lib/kitchen/choose";
import { FRONT_FINISHES } from "@/lib/kitchen/finishes";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { frontMaterial, hasFront } from "@/lib/kitchen/paint";
import { styleOf } from "@/lib/kitchen/uppers";
import { KITCHEN_TEMPLATES, templateById, type KitchenTemplate } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const large = kitchenRoom(5200, 4200);
const fitted = (id: string, room = large, current = undefined as Parameters<typeof fitTemplateToRoom>[2]) => {
  const f = fitTemplateToRoom(templateById(id)!, room, { makeId: idFactory(), ...current });
  if (!f.ok) throw new Error(f.reason);
  return f.layout;
};
const chairs = (layout: ReturnType<typeof fitted>) => objectsOf(layout).filter((o) => o.catalogId === "stol-druri-zi");

describe("the style of an upper row", () => {
  it("is none when a cabinet without a card hangs in it", () => {
    const uppers = fitted("rresht-vogel-gri").cabinets.filter((c) => kindOf(c.config) === "upper");
    const plain = uppers.map((c) => ({ ...c, config: { ...c.config, component: undefined } }));
    const shelf = { ...uppers[0], config: { ...uppers[0].config, component: "lart-raft" } };
    expect(styleOf([shelf])).toBe("shelves");
    expect(styleOf([shelf, ...plain.slice(1)])).toBeNull();
  });
});

describe("the ready-made kitchens", () => {
  it("are six of every shape, each with its own id, name and look", () => {
    for (const shape of ["row", "l", "u", "island"]) expect(KITCHEN_TEMPLATES.filter((t) => t.shape === shape)).toHaveLength(6);
    for (const key of ["id", "name"] as const) expect(new Set(KITCHEN_TEMPLATES.map((t) => t[key])).size).toBe(24);
    for (const look of ["light", "wood", "dark", "color", "two"] as const) expect(KITCHEN_TEMPLATES.filter((t) => t.looks.includes(look)).length).toBeGreaterThan(1);
    for (const t of KITCHEN_TEMPLATES) expect(t.looks.includes("two")).toBe(t.accent !== undefined);
  });

  it("never differ only in colour", () => {
    const built = ({ shape, runs }: KitchenTemplate) => JSON.stringify([shape, runs]);
    expect(new Set(KITCHEN_TEMPLATES.map(built)).size).toBe(24);
  });

  it("wish only for widths their cards are made in", () => {
    for (const m of KITCHEN_TEMPLATES.flatMap((t) => t.runs).flatMap((r) => r.modules)) if (m.widths) expect(m.widths).toContain(m.preferredMm);
  });

  it("fit small rooms: two rows at walls of 2.4 m and two L kitchens from 2.4 × 2.4 m", () => {
    const fits = (room = large, shape = "") => KITCHEN_TEMPLATES.filter((t) => t.shape === shape && fitTemplateToRoom(t, room, { makeId: idFactory() }).ok).length;
    expect(fits(kitchenRoom(2400, 3000, { openings: [] }), "row")).toBeGreaterThanOrEqual(2);
    expect(fits(kitchenRoom(2400, 2400, { openings: [] }), "l")).toBeGreaterThanOrEqual(2);
  });

  it("offer a new L room at least four kitchens of its shape", () => {
    const room = kitchenRoom(3600, 3000);
    expect(KITCHEN_TEMPLATES.filter((t) => t.shape === "l" && fitTemplateToRoom(t, room, { makeId: idFactory() }).ok).length).toBeGreaterThanOrEqual(4);
  });
});

describe("two colours", () => {
  it.each(KITCHEN_TEMPLATES.filter((t) => t.accent).map((t) => [t.id, t] as const))("%s has the second colour only where it belongs", (id, t) => {
    const layout = fitted(id);
    const second = FRONT_FINISHES.find((f) => f.id === t.accent!.fronts)!.materialId;
    const colored = layout.cabinets.filter((c) => hasFront(c) && frontMaterial(layout, c) === second);
    expect(colored.length).toBeGreaterThan(0);
    if (t.accent!.on === "upper") expect(colored).toEqual(layout.cabinets.filter((c) => hasFront(c) && kindOf(c.config) === "upper"));
    if (t.accent!.on === "tall") expect(colored).toEqual(layout.cabinets.filter((c) => hasFront(c) && categoryOf(c.config) === "tall"));
  });

  it("give way to a colour chosen for the whole kitchen", () => {
    const template = templateById("rresht-dy-ngjyra")!;
    const fit = fitKitchen(large, { template, pins: {}, finishes: { fronts: "sage" }, current: fitted("l-arra-bardhe"), makeId: idFactory() });
    if (!fit.ok) throw new Error(fit.reason);
    expect(new Set(fit.layout.cabinets.filter(hasFront).map((c) => frontMaterial(fit.layout, c)))).toEqual(new Set(["preview:sage"]));
  });
});

describe("an island with seats", () => {
  it.each(["ishull-ulese-antracit", "ishull-ulese-arra"])("%s has stools under a deeper worktop", (id) => {
    const layout = fitted(id);
    expect(chairs(layout)).toHaveLength(3);
    expect(layout.countertops.filter((t) => t.overhang.back === 300)).toHaveLength(1);
  });

  it("takes its stools along when another kitchen comes, but leaves the others", () => {
    const layout = fitted("ishull-ulese-arra");
    const [seat] = chairs(layout);
    const own = { ...seat, id: "own", placement: { ...seat.placement, xMm: 3600, yMm: 3200 } };
    const current = { ...layout, objects: [...objectsOf(layout), own] };
    expect(chairs(fitted("rresht-vogel-lis", large, { current })).map((c) => c.id)).toEqual(["own"]);
    expect(chairs(fitted("ishull-ulese-arra", large, { current: layout }))).toHaveLength(3);
  });

  it("also takes the chairs of an older kitchen along", () => {
    const layout = fitted("ishull-ulese-arra");
    const older = { ...layout, objects: objectsOf(layout).map((o) => (o.catalogId === "stol-druri-zi" ? { ...o, catalogId: "karrige" } : o)) };
    expect(objectsOf(fitted("ishull-ulese-arra", large, { current: older })).filter((o) => o.catalogId === "karrige")).toHaveLength(0);
  });
});
