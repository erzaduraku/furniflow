import { FILLER_WIDTH_RANGE, isFloatingShelf, isPanel } from "@/engines/cabinet";
import { stableStringify } from "@/engines/manufacturing";
import { validateItem, type RoomContext } from "@/features/furniture/layout/collision";
import { underWorktopObjects } from "@/features/furniture/layout/countertops";
import { objectsOf } from "@/features/furniture/layout/objects";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";

import { placedCabinet } from "./cabinets";
import { fillerConfig } from "./filler-config";
import { DEFAULT_FILLER_RULES } from "./filler-rules";
import type { MakeId } from "./fittings";
import { PANEL_LABELS as L } from "./labels";
import { wallLetter } from "./room-shapes";
import { alongOf, inwardOf, placementAt, sameDirection } from "./run-frame";
import { findUnit, gapsOf, gapWidth, isFillerItem, isShelfUnit, isTallKind, kitchenRuns, TOUCH_MM, unitEnd, type KitchenRun, type Unit } from "./units";

/*
 * End panels and dishwasher fronts. An end panel covers the visible side at the free end of a row and stays with that
 * end when the row changes; somebody asks for it. A dishwasher front belongs to its dishwasher: a new one comes with it.
 * Both follow the cabinet beside them (height, depth, front material), like fillers.
 */

export type PanelSide = "left" | "right" | "front";
type Place = { run: KitchenRun; unit: Unit; side: PanelSide };

const sideOf = ({ config }: PlacedCabinet): PanelSide => (config.filler?.kind === "dishwasher" ? "front" : config.filler?.side === "left" ? "left" : "right");

export const unchanged = (a: PlacedCabinet, b: PlacedCabinet) => a.name === b.name && stableStringify([a.placement, a.config]) === stableStringify([b.placement, b.config]);

/** The unit whose side or front a panel covers. */
export function placeOf(runs: readonly KitchenRun[], panel: PlacedCabinet): Place | null {
  const side = sideOf(panel);
  const at = { x: panel.placement.xMm, y: panel.placement.yMm };
  const level = categoryOf(panel.config) === "wall" ? "upper" : "base";
  for (const run of runs) {
    if (run.level !== level || !sameDirection(panel.placement.rotationDeg, run.frame.rotationDeg) || Math.abs(inwardOf(run.frame, at)) >= 60) continue;
    const s = alongOf(run.frame, at);
    const edge = (u: Unit) => (side === "left" ? u.s - panel.config.width : side === "right" ? unitEnd(u) : u.s);
    const unit = run.units.find((u) => (side !== "front" || u.kind === "dishwasher") && Math.abs(edge(u) - s) <= TOUCH_MM);
    if (unit) return { run, unit, side };
  }
  return null;
}

/** The last unit of the row on this side, going from unit to unit while they touch; a floating shelf covers no side. */
function rowEnd(layout: LayoutDocument, { run, unit, side }: Place): Unit {
  const next = run.units.find((u) => u !== unit && !isShelfUnit(layout, u) && Math.abs(side === "left" ? unitEnd(u) - unit.s : u.s - unitEnd(unit)) <= TOUCH_MM);
  return next ? rowEnd(layout, { run, unit: next, side }) : unit;
}

/** Where the panel of `was` goes in the changed kitchen. */
export function placeAfter(layout: LayoutDocument, runs: readonly KitchenRun[], was: Place): Place | null {
  const { side } = was;
  if (side === "front") {
    const found = findUnit(runs, was.unit.id);
    return found && { run: found.run, unit: found.unit, side };
  }
  const index = was.run.units.indexOf(was.unit);
  // The unit at the end may be gone: then the next one inwards is the end.
  const inwards = side === "right" ? was.run.units.slice(0, index + 1).reverse() : was.run.units.slice(index);
  const standing = inwards.flatMap((u) => findUnit(runs, u.id) ?? []);
  // A cabinet carried to another wall leaves the panel at its old row.
  const found = standing.find((f) => f.run.key === was.run.key) ?? standing[0];
  const row = found?.run ?? runs.find((r) => r.key === was.run.key);
  // Uppers that were hung anew have other ids.
  const unit = found?.unit ?? row?.units.reduce((a, b) => (Math.abs(b.s - was.unit.s) < Math.abs(a.s - was.unit.s) ? b : a));
  return row && unit ? { run: row, side, unit: rowEnd(layout, { run: row, unit, side }) } : null;
}

/** The cabinet a panel looks like: the covered one, or for a dishwasher the nearest low one, if possible with a front. */
function sourceOf(layout: LayoutDocument, { run, unit }: Place): PlacedCabinet | undefined {
  const cabinetOf = (id: string) => layout.cabinets.find((c) => c.id === id);
  if (unit.kind !== "dishwasher") return cabinetOf(unit.id);
  const near = run.units
    .filter((u) => u.kind !== "dishwasher" && !isTallKind(u.kind))
    .sort((a, b) => Math.abs(a.s - unit.s) - Math.abs(b.s - unit.s))
    .flatMap((u) => cabinetOf(u.id) ?? []);
  const hasFront = (c: PlacedCabinet) => c.config.sections.some((s) => s.front !== "open" && s.front !== "niche");
  const all = [...near, ...layout.cabinets.filter((c) => !isFillerItem(c) && categoryOf(c.config) === "base")];
  return all.find(hasFront) ?? all[0];
}

/** Nothing covers this side, and no filler belongs there. */
function isFree(ctx: RoomContext, layout: LayoutDocument, { run, unit, side }: Place, widthMm: number): boolean {
  if (side === "front") return unit.kind === "dishwasher";
  if ((run.level !== "base" && run.level !== "upper") || rowEnd(layout, { run, unit, side }) !== unit) return false;
  const config = layout.cabinets.find((c) => c.id === unit.id)?.config;
  // A floating shelf has no side to cover.
  if (config?.blindCorner?.side === side || (config && isFloatingShelf(config))) return false;
  const gap = gapsOf(ctx, layout, run).find((g) => (side === "left" ? g.right : g.left)?.id === unit.id);
  // What is left beside the panel must not be a gap that the worktop or a filler closes.
  return !gap || gap.open || gapWidth(gap) - widthMm > FILLER_WIDTH_RANGE[1];
}

/** The panel at this place; null when there is no room for it. `layout` may not hold it yet. */
function makePanel(ctx: RoomContext, layout: LayoutDocument, place: Place, id: string): PlacedCabinet | null {
  const { run, unit, side } = place;
  const source = sourceOf(layout, place);
  if (!source || !isFree(ctx, layout, place, source.config.frontThickness)) return null;
  const front = side === "front";
  const width = front ? unit.widthMm : source.config.frontThickness;
  const config = fillerConfig(source.config, id, width, { kind: front ? "dishwasher" : "end", side: front ? "between" : side, scribe: 0, battenWidth: DEFAULT_FILLER_RULES.battenMm });
  if (front) {
    config.handle = { ...source.config.handle };
    config.hardware = { ...config.hardware, handle: source.config.hardware.handle };
    config.materials.handle = source.config.materials.handle;
    if (source.config.colors.handle) config.colors.handle = source.config.colors.handle;
    if (source.config.hardwareStyle?.handle) config.hardwareStyle = { handle: source.config.hardwareStyle.handle };
  }
  const { frame } = run;
  const where = { wall: frame.wallId === null ? null : wallLetter(ctx.doc.walls, frame.wallId), upper: run.level === "upper" };
  const { xMm, yMm, elevationMm } = source.placement;
  // A dishwasher may take its look from a cabinet of another row, but it stands in its own.
  const own = run.units.some((u) => u.id === source.id);
  const s = side === "left" ? unit.s - width : side === "right" ? unitEnd(unit) : unit.s;
  const panel = placedCabinet(config, front ? L.frontName(where.wall) : L.endName({ ...where, side }), placementAt(frame, s, own ? elevationMm : 0, own ? inwardOf(frame, { x: xMm, y: yMm }) : 0));
  return validateItem(ctx, { ...layout, cabinets: [...layout.cabinets, panel] }, id).length ? null : panel;
}

type RefitPanels = { before: LayoutDocument | null; after: LayoutDocument; /** `after` with its fillers, without panels. */ bare: LayoutDocument; runs: readonly KitchenRun[]; runsBefore: readonly KitchenRun[]; makeId: MakeId; /** New dishwashers get a front. */ addFronts: boolean };

/** The panels of `before` (and the ones only `after` has) worked out again for the cabinets of `bare`. */
export function refitPanels(ctx: RoomContext, { before, after, bare, runs, runsBefore, makeId, addFronts }: RefitPanels): PlacedCabinet[] {
  const panelsIn = (layout: LayoutDocument | null) => layout?.cabinets.filter((c) => isPanel(c.config)) ?? [];
  const had = panelsIn(before);
  const added = panelsIn(after).filter((p) => !had.some((h) => h.id === p.id));
  const dishwashersBefore = new Set(before ? objectsOf(before).map((o) => o.id) : []);
  const isNew = (u: Unit) => addFronts && u.kind === "dishwasher" && !dishwashersBefore.has(u.id);
  if (!had.length && !added.length && !addFronts) return [];

  const out = new Map<string, PlacedCabinet>();
  let layout = bare;
  const put = (place: Place | null, id: () => string, previous: PlacedCabinet[]) => {
    const key = place && `${place.side}:${place.unit.id}`;
    if (!place || !key || out.has(key)) return;
    const made = makePanel(ctx, layout, place, id());
    if (!made) return;
    const panel = previous.find((p) => unchanged(p, made)) ?? made;
    out.set(key, panel);
    layout = { ...layout, cabinets: [...layout.cabinets, panel] };
  };
  const now = new Map(after.cabinets.map((c) => [c.id, c]));
  for (const panel of had) {
    const was = placeOf(runsBefore, panel);
    put(was && placeAfter(bare, runs, was), () => panel.id, [panel, now.get(panel.id) ?? panel]);
  }
  for (const panel of added) put(placeOf(runs, panel), () => panel.id, [panel]);
  for (const run of runs) for (const unit of run.units) if (isNew(unit)) put({ run, unit, side: "front" }, makeId, []);
  return [...out.values()];
}

/** What a click on this item means: the front of a dishwasher stands for the machine behind it. */
export function itemBehind(layout: LayoutDocument, id: string): string {
  const front = layout.cabinets.find((c) => c.id === id && c.config.filler?.kind === "dishwasher")?.placement;
  return (front && underWorktopObjects(layout).find((o) => Math.hypot(o.placement.xMm - front.xMm, o.placement.yMm - front.yMm) < 60)?.id) ?? id;
}

export type PanelChoice = { side: PanelSide; panel: PlacedCabinet | null };

/** The sides of a unit that have a panel or can get one; a dishwasher also has its front. */
export function panelChoices(ctx: RoomContext, layout: LayoutDocument, id: string): PanelChoice[] {
  const runs = kitchenRuns(ctx, layout);
  const found = findUnit(runs, id);
  if (!found) return [];
  const mine = layout.cabinets.filter((c) => isPanel(c.config)).flatMap((panel) => {
    const place = placeOf(runs, panel);
    return place?.unit.id === id ? [{ side: place.side, panel }] : [];
  });
  return (["front", "left", "right"] as const).flatMap((side): PanelChoice[] => {
    const own = mine.find((m) => m.side === side);
    if (own) return [own];
    return makePanel(ctx, layout, { run: found.run, unit: found.unit, side }, "new") ? [{ side, panel: null }] : [];
  });
}

/** Adds the panel, or takes it away; null when it is already so or there is no room. */
export function setPanel(ctx: RoomContext, layout: LayoutDocument, { id, side, on }: { id: string; side: PanelSide; on: boolean }, makeId: MakeId): LayoutDocument | null {
  const choice = panelChoices(ctx, layout, id).find((c) => c.side === side);
  if (!choice || Boolean(choice.panel) === on) return null;
  if (!on) return { ...layout, cabinets: layout.cabinets.filter((c) => c !== choice.panel) };
  const found = findUnit(kitchenRuns(ctx, layout), id);
  const panel = found && makePanel(ctx, layout, { run: found.run, unit: found.unit, side }, makeId());
  return panel && { ...layout, cabinets: [...layout.cabinets, panel] };
}
