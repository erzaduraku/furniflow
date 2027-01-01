import { describe, expect, it } from "vitest";

import { cabinetConfigSchema, createPresetConfig, generateCabinet, WORKSHOP_PRESETS, type CabinetConfig } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, type ManufacturingInput, type ManufacturingMaterial } from "@/engines/manufacturing";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { componentOf, KITCHEN_COMPONENTS } from "@/lib/kitchen/components";
import { canDuplicate, editKitchen } from "@/lib/kitchen/edit";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { componentConfig } from "@/lib/kitchen/cabinets";
import { itemLevel } from "@/lib/kitchen/library-item";
import { placeItem } from "@/lib/kitchen/places";
import { findUnit, kitchenRuns } from "@/lib/kitchen/units";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

const room = kitchenRoom(6000, 4600, { openings: [] });
const ctx = roomContext(room);
const empty: LayoutDocument = { projectId: room.projectId, roomId: room.id, cabinets: [], countertops: [], objects: [], materialDefaults: {} };
const SIZES = KITCHEN_COMPONENTS.flatMap((c) => c.widths.flatMap((widthMm) => (c.heights ?? [undefined]).map((heightMm) => ({ c, widthMm, heightMm, title: `${c.id} ${widthMm}${heightMm ? ` × ${heightMm}` : ""}` }))));

/** Codes of the errors that would stop the workshop, with every board in stock on 2800 × 2070 mm sheets. */
function blocking(config: CabinetConfig): string[] {
  const made = generateCabinet(config);
  if (!made.ok) return made.errors.map((e) => e.code);
  const boards = new Map<string, ManufacturingMaterial>();
  for (const p of made.cabinet.parts) {
    if (p.materialId) boards.set(p.materialId, { id: p.materialId, name: p.materialId, productCode: "x", category: "melamine", thicknessMm: p.thickness, sheet: { length: 2800, width: 2070 }, hasGrain: false, wastePct: 10, source: "database" });
  }
  const input = { project: { id: "p", name: "p", currency: "EUR" }, cabinets: [{ instanceId: config.id, name: "k", quantity: 1, config, position: null, room: null }], countertops: [], catalog: { materials: [...boards.values()], hardware: [] }, settings: DEFAULT_MANUFACTURING_SETTINGS } as unknown as ManufacturingInput;
  return generateManufacturing(input).issues.filter((i) => i.severity === "error").map((i) => i.code);
}
const presetErrors = new Set(WORKSHOP_PRESETS.flatMap((p) => blocking(createPresetConfig(p.id, p.id)!)));

/** What a component needs on the wall before it can hang there. */
function start(level: string, makeId: () => string): LayoutDocument {
  if (level !== "second") return empty;
  return placeItem(ctx, empty, { componentId: "lart-2-dyer", widthMm: 1200, heightMm: 720 }, { makeId, rules: DEFAULT_FILLER_RULES })!.layout;
}

describe("library components", () => {
  it("has the workshop's own first, unique ids and about 40 more cards", () => {
    expect(KITCHEN_COMPONENTS.slice(0, WORKSHOP_PRESETS.length).map((c) => c.id)).toEqual(WORKSHOP_PRESETS.map((p) => p.id));
    expect(new Set(KITCHEN_COMPONENTS.map((c) => c.id)).size).toBe(KITCHEN_COMPONENTS.length);
    expect(KITCHEN_COMPONENTS.length - WORKSHOP_PRESETS.length).toBe(43);
  });

  it.each(SIZES)("$title is made without new blocking errors", ({ c, widthMm, heightMm }) => {
    const config = componentConfig(c, "k", widthMm, heightMm);
    expect(blocking(config).filter((code) => !presetErrors.has(code))).toEqual([]);
    const made = generateCabinet(config);
    if (!made.ok) throw new Error("invalid");
    const fronts = made.cabinet.parts.filter((p) => p.group === "fronts" && p.kind === "panel");
    const sections = config.sections.reduce((n, s) => n + (s.front === "drawers" ? s.drawerCount : s.front === "doors" || s.front === "flap" ? s.doorCount : 0), 0);
    expect(fronts.length).toBeGreaterThanOrEqual(sections);
    for (const p of fronts) expect(p.edges.length, `${p.key} has no edging`).toBeTruthy();
    // Reopened from the database it is still the same cabinet.
    expect(cabinetConfigSchema.parse(JSON.parse(JSON.stringify(config)))).toEqual(config);
  });

  it.each(SIZES)("$title goes in, is resized, copied and moved as itself", ({ c, widthMm, heightMm }) => {
    const makeId = idFactory();
    const level = itemLevel({ componentId: c.id, widthMm });
    const before = start(level, makeId);
    const placed = placeItem(ctx, before, { componentId: c.id, widthMm, heightMm }, { makeId, rules: DEFAULT_FILLER_RULES });
    expect(placed, "no place in an empty room").not.toBeNull();
    const id = placed!.selectId!;
    const check = (layout: LayoutDocument, cabinetId: string, width: number) => {
      expect(validateLayout(ctx, layout)).toEqual([]);
      const config = layout.cabinets.find((k) => k.id === cabinetId)!.config;
      expect(componentOf(config)).toBe(c);
      expect(config.type).toBe(c.type(width));
      expect(config.width).toBe(width);
      expect(config.sections).toEqual(c.sections(width, config.height));
    };
    check(placed!.layout, id, widthMm);
    const unit = findUnit(kitchenRuns(ctx, placed!.layout), id)!.unit;
    if (!unit.widths) return;
    for (const other of c.widths) {
      if (other === widthMm) continue;
      const resized = editKitchen(ctx, placed!.layout, { type: "resize", id, widthMm: other }, makeId);
      expect(resized, `to ${other}`).not.toBeNull();
      check(resized!.layout, id, other);
    }
    expect(editKitchen(ctx, placed!.layout, { type: "resize", id, widthMm: widthMm + 10 }, makeId)).toBeNull();
    if (canDuplicate(unit) && level !== "second") {
      const copy = editKitchen(ctx, placed!.layout, { type: "duplicate", id }, makeId);
      expect(copy, "copy").not.toBeNull();
      check(copy!.layout, copy!.selectId!, widthMm);
      const moved = editKitchen(ctx, copy!.layout, { type: "move", id, toIndex: 1 }, makeId);
      expect(moved, "move").not.toBeNull();
      check(moved!.layout, id, widthMm);
    }
  });
});

describe("neighbours of a library cabinet", () => {
  const makeId = idFactory();
  const put = (layout: LayoutDocument, componentId: string, widthMm: number, heightMm?: number) => placeItem(ctx, layout, { componentId, widthMm, heightMm }, { makeId, rules: DEFAULT_FILLER_RULES })!;

  it("only get widths of their own list when they make room", () => {
    const narrow = roomContext(kitchenRoom(3000, 3000, { openings: [] }));
    let layout = empty;
    for (const [id, w] of [["sirtare-3", 1000], ["poshte-2-dyer", 1000], ["sirtare-4", 600]] as const) layout = placeItem(narrow, layout, { componentId: id, widthMm: w }, { makeId, rules: DEFAULT_FILLER_RULES, prefer: narrow.doc.walls[0].id })!.layout;
    const key = `${narrow.doc.walls[0].id}:base`;
    const result = editKitchen(narrow, layout, { type: "insert", runKey: key, s: 1000, item: { componentId: "lavaman", widthMm: 900 } }, makeId)!;
    expect(result).not.toBeNull();
    for (const c of result.layout.cabinets) if (componentOf(c.config)) expect(componentOf(c.config)!.widths).toContain(c.config.width);
  });

  it("the upper row keeps one height", () => {
    const first = put(empty, "lart-1-dere", 600, 900);
    const second = put(first.layout, "lart-2-dyer", 800, 720);
    expect(second.layout.cabinets.map((c) => c.config.height)).toEqual([900, 900]);
  });

  it("another number of drawers is another card", () => {
    const one = put(empty, "sirtare-3", 600);
    const four = editKitchen(ctx, one.layout, { type: "count", id: one.selectId!, count: 4 }, makeId)!;
    expect(four.layout.cabinets[0]).toMatchObject({ name: "4 sirtarë 60", config: { component: "sirtare-4" } });
  });

  it("chosen uppers step aside for a hood and stay what they are", () => {
    let layout = put(empty, "sirtare-3", 600).layout;
    const walls = { wall: ctx.doc.walls[0].id };
    for (const id of ["lart-raft", "lart-ngritese"]) layout = placeItem(ctx, layout, { componentId: id, widthMm: 600 }, { makeId, rules: DEFAULT_FILLER_RULES, prefer: walls.wall })!.layout;
    const run = kitchenRuns(ctx, layout).find((r) => r.level === "base")!;
    const result = editKitchen(ctx, layout, { type: "insert", runKey: run.key, s: 600, item: { componentId: "furre-sirtar", widthMm: 600 } }, makeId)!;
    expect(result.layout.cabinets.map((c) => c.config.component)).toEqual(expect.arrayContaining(["lart-raft", "lart-ngritese", "furre-sirtar"]));
    expect(validateLayout(ctx, result.layout)).toEqual([]);
  });
});
