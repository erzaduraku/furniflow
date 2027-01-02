import { FILLER_WIDTH_RANGE, isLCorner, section, type CabinetConfig } from "@/engines/cabinet";
import { newLayoutIssues, validateLayout, type RoomContext } from "@/features/furniture/layout/collision";
import { objectsOf } from "@/features/furniture/layout/objects";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import type { UpperStyle } from "@/lib/templates/types";

import { arrange, canBeWide, canTake, widthLimits, type Edge } from "./arrange";
import { BASE_DEPTH_MM, doorsFor, kindOf, kitchenConfig, moduleName, placedCabinet, upperConfig, type CabinetKind } from "./cabinets";
import { componentName, componentOf, drawersComponent } from "./components";
import { currentFinishes, withHandle } from "./finishes";
import { alternatives, defaultAppliances, DISHWASHER_WIDTH_MM, dishwasherAt, hostedAppliances, keptModels, missingAppliances, withAppliances, withWorktops, type HostedMap, type MakeId } from "./fittings";
import { classifyGap, DEFAULT_FILLER_RULES, type FillerRules } from "./filler-rules";
import { addFiller, kitchenGaps, refitFillers, withoutFillers } from "./fillers";
import { withLCorner } from "./l-corner";
import { componentInWidth, fitsIsland, heightOfBase, isDishwasher, itemLevel, makeItem, type KitchenItem } from "./library-item";
import { withEdging } from "./new-cabinets";
import { withClearWorktops } from "./on-worktop";
import { setPanel, type PanelSide } from "./panels";
import { withPanelRoom } from "./panel-room";
import { passedBy, reordered, standAt, stepAside, wayOf } from "./reorder";
import { floating } from "./second-row";
import { alongOf, inwardOf, placementAt, wallRunFrame, type Interval } from "./run-frame";
import { blockedOn, cornersOf, findUnit, gapWidth, isCornerUnit, isFillerItem, kitchenRuns, reachAt, TOUCH_MM, unitEnd, type Gap, type KitchenRun, type Unit } from "./units";
import { planUppers, styleOf } from "./uppers";
import { liftUppers, upperRowOf } from "./upper-row";

/** One-step changes of a finished kitchen. Every change moves the neighbours, the worktop and the appliances with it. */

/** What a base unit can be turned into; `hob` is the oven cabinet with hob and hood. */
export type EditKind = "door" | "drawer" | "open" | "hob" | "dishwasher";

export type KitchenEdit =
  /** `edge` is the side that is pulled; without it the row decides which side gives way. */
  | { type: "resize"; id: string; widthMm: number; edge?: Edge }
  | { type: "kind"; id: string; kind: EditKind }
  | { type: "count"; id: string; count: number }
  /** The copy stands right after the original, or at place `toIndex` of the row. */
  | { type: "duplicate"; id: string; toIndex?: number }
  | { type: "remove"; id: string }
  /**
   * `ids`: other cabinets of the row that move along; `toIndex` is the place of the first one in the finished row.
   * `uppers`: cabinets above them that move in the same step, because the hood between them follows the hob.
   */
  | { type: "move"; id: string; toIndex: number; ids?: readonly string[]; uppers?: { ids: readonly string[]; toIndex: number } }
  /** The whole upper row hangs with its lower edge at this height above the floor. */
  | { type: "lift"; id: string; elevationMm: number }
  | { type: "insert"; runKey: string; s: number; widthMm: number; kind: EditKind | "upper" }
  /** A cabinet of the library; the wall is taken from `runKey`, the row from the cabinet. Corner cabinets go to the nearer end. */
  | { type: "insert"; runKey: string; s: number; item: KitchenItem }
  /** Another model for an appliance of this cabinet; `from` is null for one that it should have and does not. */
  | { type: "appliance"; id: string; from: string | null; to: string }
  /** Closes the gap that starts at `s` with a filler. */
  | { type: "filler"; runKey: string; s: number }
  /** End panel on a free side of this unit, or the front of a dishwasher. */
  | { type: "panel"; id: string; side: PanelSide; on: boolean };

export type EditResult = { layout: LayoutDocument; selectId: string | null };

const COPYABLE: ReadonlySet<Unit["kind"]> = new Set(["door", "drawer", "open", "upper", "tall"]);
const EDITABLE: ReadonlySet<Unit["kind"]> = new Set(["door", "drawer", "open", "hob", "dishwasher"]);

export const canDuplicate = (u: Pick<Unit, "kind" | "corner">) => COPYABLE.has(u.kind) && !isCornerUnit(u);
/** Row a cabinet of this wall or island belongs to. */
export const rowKey = (runKey: string, item: KitchenItem) => (runKey.startsWith("island:") ? runKey : `${runKey.split(":")[0]}:${itemLevel(item)}`);
/** Its drawers can be counted and changed: not one behind a pull-out or under an appliance. */
export const hasDrawerCount = (config: CabinetConfig) => config.type === "base_drawer" || !componentOf(config);
export const canChangeKind = (kind: Unit["kind"]) => EDITABLE.has(kind);

/** The same cabinet in another width: wide cabinets get two doors, narrow ones a single door. */
function resized(config: CabinetConfig, width: number): CabinetConfig {
  const own = componentInWidth(config, width);
  if (own) return own;
  const doors = doorsFor(width);
  const swap: Partial<Record<CabinetConfig["type"], CabinetConfig["type"]>> =
    doors === 2 ? { base_single_door: "base_double_door", wall_single_door: "wall_double_door" } : { base_double_door: "base_single_door", wall_double_door: "wall_single_door" };
  const kind = kindOf(config);
  if (kind !== "door" && kind !== "sink" && kind !== "upper") return { ...config, width };
  if (config.type === "wall_corner") return { ...config, width };
  return { ...config, width, type: swap[config.type] ?? config.type, sections: config.sections.map((s) => (s.front === "doors" ? { ...s, doorCount: doors } : s)) };
}

function renamed(cabinet: PlacedCabinet, before: { kind: Unit["kind"]; widthMm: number }): PlacedCabinet {
  const component = componentOf(cabinet.config);
  if (component && cabinet.name === componentName(component, before.widthMm)) return { ...cabinet, name: componentName(component, cabinet.config.width) };
  if (cabinet.name !== moduleName(before.kind, before.widthMm)) return cabinet;
  const kind = kindOf(cabinet.config);
  return kind === "filler" ? cabinet : { ...cabinet, name: moduleName(kind, cabinet.config.width) };
}

function newConfig(ctx: RoomContext, layout: LayoutDocument, kind: CabinetKind, id: string, width: number, rules: FillerRules): CabinetConfig {
  const config = kitchenConfig(kind, id, width, { baseHeightMm: heightOfBase(ctx, layout, rules), ceilingMm: ctx.doc.ceilingHeightMm });
  const handle = currentFinishes(layout).handle;
  return handle ? withHandle(config, handle) : config;
}

/** Writes the positions and widths of a row back to its cabinets and dishwashers. */
export function writeRun(layout: LayoutDocument, run: KitchenRun, units: readonly Unit[]): LayoutDocument {
  const was = new Map(run.units.map((u) => [u.id, u]));
  const now = new Map(units.map((u) => [u.id, u]));
  const shift = (u: Unit, p: PlacedCabinet["placement"]) => placementAt(run.frame, u.s, p.elevationMm, inwardOf(run.frame, { x: p.xMm, y: p.yMm }));
  return {
    ...layout,
    cabinets: layout.cabinets.map((c) => {
      const u = now.get(c.id);
      if (!u) return c;
      const old = was.get(c.id);
      if (old && old.s === u.s && old.widthMm === u.widthMm) return c;
      const next = { ...c, placement: shift(u, c.placement), config: c.config.width === u.widthMm ? c.config : resized(c.config, u.widthMm) };
      return old ? renamed(next, old) : next;
    }),
    objects: objectsOf(layout).map((o) => {
      const u = now.get(o.id);
      return u && was.get(o.id)?.s !== u.s ? { ...o, placement: shift(u, o.placement) } : o;
    }),
  };
}

/** Adds a unit's cabinet (or dishwasher) at the place of the row, before the row is written back. */
function withItem(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun, unit: Unit, rules: FillerRules, copyOf?: PlacedCabinet): LayoutDocument {
  if (unit.kind === "dishwasher") return { ...layout, objects: [...objectsOf(layout), dishwasherAt(unit.id, placementAt(run.frame, unit.s))] };
  const neighbour = layout.cabinets.find((c) => run.units.some((u) => u.id === c.id) && (unit.kind === "upper") === (kindOf(c.config) === "upper"));
  const elevation = copyOf?.placement.elevationMm ?? (unit.kind === "upper" ? (neighbour?.placement.elevationMm ?? 0) : 0);
  const base = copyOf ? { ...copyOf.config, id: unit.id } : unit.kind === "upper" ? upperConfig(unit.id, unit.widthMm, neighbour?.config.height ?? 720, null) : newConfig(ctx, layout, unit.kind, unit.id, unit.widthMm, rules);
  const handle = currentFinishes(layout).handle;
  const config = !copyOf && unit.kind === "upper" && handle ? withHandle(base, handle) : base;
  return { ...layout, cabinets: [...layout.cabinets, placedCabinet(copyOf ? config : withEdging(config, rules.newCabinets), copyOf?.name ?? moduleName(unit.kind, unit.widthMm), placementAt(run.frame, unit.s, elevation))] };
}

const withoutItem = (layout: LayoutDocument, id: string): LayoutDocument => ({
  ...layout,
  cabinets: layout.cabinets.filter((c) => c.id !== id),
  objects: objectsOf(layout).filter((o) => o.id !== id),
});

/** Uppers of a wall planned again around the hood and the tall units, joined to the uppers of the next walls. */
function replanUppers(ctx: RoomContext, layout: LayoutDocument, old: KitchenRun, makeId: MakeId, style?: UpperStyle): LayoutDocument {
  const mine = layout.cabinets.filter((c) => old.units.some((u) => u.id === c.id));
  const corner = (side: "left" | "right") => mine.some((c) => c.config.type === "wall_corner" && c.config.blindCorner?.side === side);
  // Each end is looked up from its own end of the row, past a hood that now hangs in between.
  const open = { ...layout, objects: [] };
  const first = reachAt(ctx, open, old, old.units[0].s + 1);
  const last = reachAt(ctx, open, old, unitEnd(old.units[old.units.length - 1]) - 1);
  const rest = { ...layout, cabinets: layout.cabinets.filter((c) => !mine.includes(c)) };
  // The corner stays as wide as it was built, whatever the rules say today. A tall unit there reaches further out.
  const covered = mine.flatMap((c) => (c.config.type === "wall_corner" && c.config.blindCorner ? [c.config.blindCorner.width] : []));
  const inset = (mm: number) => (mm < BASE_DEPTH_MM ? mm : 0);
  const planned = planUppers(ctx, rest, old.frame, makeId, {
    style,
    cornerAt: corner("left") && corner("right") ? "both" : corner("left") ? "start" : corner("right") ? "end" : null,
    insetStartMm: first?.joinStart ? inset(first.from) : 0,
    insetEndMm: last?.joinEnd ? inset(old.frame.lengthMm - last.to) : 0,
    cornerOffsetMm: covered.length ? Math.max(...covered) : undefined,
    elevationMm: mine[0]?.placement.elevationMm,
  });
  const handle = currentFinishes(layout).handle;
  // Each one looks like the cabinet that hung nearest to its place.
  const middleOf = (c: PlacedCabinet) => alongOf(old.frame, { x: c.placement.xMm, y: c.placement.yMm }) + c.config.width / 2;
  const nearest = (c: PlacedCabinet) => mine.reduce((a, b) => (Math.abs(middleOf(b) - middleOf(c)) < Math.abs(middleOf(a) - middleOf(c)) ? b : a));
  return { ...rest, cabinets: [...rest.cabinets, ...planned.map((c) => keepLook(handle ? { ...c, config: withHandle(c.config, handle) } : c, nearest(c)))] };
}

/** Appliances of `after` that found no place although their cabinet should have them. */
function missesAppliance(ctx: RoomContext, before: LayoutDocument, after: LayoutDocument, hosted?: HostedMap): boolean {
  const had = hosted ?? hostedAppliances(before);
  const has = hostedAppliances(after);
  const typeBefore = new Map(before.cabinets.map((c) => [c.id, c.config.type]));
  return after.cabinets.some((c) => {
    const wanted = typeBefore.get(c.id) === c.config.type ? keptModels(c, had.get(c.id) ?? []) : defaultAppliances(ctx, c);
    return wanted.some((a) => !has.get(c.id)?.includes(a));
  });
}

/** Worktop, appliances and upper cabinets after a change; null when the result would not be a valid kitchen. `hosted`: the appliances each cabinet gets, when they change. */
export function finishEdit(ctx: RoomContext, before: LayoutDocument, changed: LayoutDocument, makeId: MakeId, hosted?: HostedMap): LayoutDocument | null {
  const known = validateLayout(ctx, before);
  const loose = new Set(floating(ctx, before));
  const valid = (l: LayoutDocument) => newLayoutIssues(known, validateLayout(ctx, l)).length === 0 && !missesAppliance(ctx, before, l, hosted) && floating(ctx, l).every((id) => loose.has(id));
  const topped = withWorktops(ctx, changed, makeId);
  const next = withAppliances(ctx, before, topped, makeId, hosted);
  if (valid(next)) return next;

  // The hood or a tall unit now stands where upper cabinets hang: hang them again around it.
  const upperRuns = kitchenRuns(ctx, topped).filter((r) => r.level === "upper");
  const isUpper = new Set(upperRuns.flatMap((r) => r.units.map((u) => u.id)));
  let bare = withAppliances(ctx, before, { ...topped, cabinets: topped.cabinets.filter((c) => !isUpper.has(c.id)) }, makeId, hosted);
  if (!valid(bare)) return null;
  const uppers = topped.cabinets.filter((c) => isUpper.has(c.id));
  for (const run of upperRuns) {
    const kept = { ...bare, cabinets: [...bare.cabinets, ...uppers.filter((c) => run.units.some((u) => u.id === c.id))] };
    if (newLayoutIssues(known, validateLayout(ctx, kept)).length === 0) bare = kept;
    else if (kept.cabinets.some((c) => componentOf(c.config) && run.units.some((u) => u.id === c.id))) {
      // Chosen one by one from the library: they step aside, and none of them is replaced by another kind.
      const aside = stepAside(run.units, blockedOn(ctx, kept, run), run.frame.lengthMm, cornersOf(kept));
      // A row of one style is hung anew in that style, when it has no room or would reach past the cabinets below.
      const rowEnd = Math.max(...[...run.units, ...kitchenRuns(ctx, kept).filter((r) => r.level !== "upper" && r.frame.wallId === run.frame.wallId).flatMap((r) => r.units)].map(unitEnd));
      const fits = aside?.every((u) => unitEnd(u) <= rowEnd + TOUCH_MM);
      const alike = fits ? null : styleOf(kept.cabinets.filter((c) => run.units.some((u) => u.id === c.id)));
      if (!aside && !alike) return null;
      bare = alike ? replanUppers(ctx, kept, run, makeId, alike) : writeRun(kept, run, aside!);
    } else bare = replanUppers(ctx, kept, run, makeId);
  }
  return valid(bare) ? bare : null;
}

/** Fillers and worktop once the cabinets stand where they should; null when that is not a valid kitchen. */
function withFillers(ctx: RoomContext, before: LayoutDocument, edited: LayoutDocument, makeId: MakeId, rules: FillerRules, keepId?: string): LayoutDocument | null {
  const changed = withPanelRoom(ctx, before, edited);
  const filled = refitFillers(ctx, before, changed, { rules, makeId, fill: true, keepId });
  if (filled === changed) return changed;
  const topped = withWorktops(ctx, filled, makeId);
  return newLayoutIssues(validateLayout(ctx, before), validateLayout(ctx, topped)).length === 0 ? topped : null;
}

/**
 * The row after the gap beside `units[index]` grew by `delta`: units slide until a door, drawer or open cabinet (or
 * another gap) can take the difference. `dir` leads away from the gap.
 */
function giveWay(run: KitchenRun, gaps: readonly Gap[], index: number, dir: -1 | 1, delta: number, rules: FillerRules): Unit[] | null {
  const units = run.units.map((u) => ({ ...u }));
  for (let i = index; i >= 0 && i < units.length; i += dir) {
    const [unit, was] = [units[i], run.units[i]];
    if (isCornerUnit(unit)) return null;
    const widthMm = unit.widthMm - delta;
    if (canTake(unit, widthMm)) {
      unit.widthMm = widthMm;
      if (dir > 0) unit.s += delta;
      return units;
    }
    unit.s += dir * delta;
    const next = run.units[i + dir];
    if (next && Math.abs((dir > 0 ? next.s : unitEnd(next)) - (dir > 0 ? unitEnd(was) : was.s)) <= TOUCH_MM) continue;
    const hole = gaps.find((g) => (dir > 0 ? g.left : g.right)?.id === unit.id);
    return hole && gapWidth(hole) >= delta && classifyGap(gapWidth(hole) - delta, rules) !== "small" ? units : null;
  }
  return null;
}

/** A filler in another width: the cabinets beside it give or take the difference. */
function resizeFiller(ctx: RoomContext, layout: LayoutDocument, filler: PlacedCabinet, widthMm: number, makeId: MakeId, rules: FillerRules): EditResult | null {
  const [min, max] = FILLER_WIDTH_RANGE;
  const gaps = kitchenGaps(ctx, layout);
  const gap = gaps.find((g) => g.filler?.id === filler.id);
  if (!gap || !Number.isInteger(widthMm) || widthMm < min || widthMm > max) return null;
  const delta = widthMm - gapWidth(gap);
  if (delta === 0) return { layout, selectId: filler.id };
  const bare = withoutFillers(layout);
  const run = gap.run;
  for (const [unit, dir] of [[gap.right, 1], [gap.left, -1]] as const) {
    const units = unit && giveWay(run, gaps.filter((g) => g.run === run), run.units.indexOf(unit), dir, delta, rules);
    const moved = units && finishEdit(ctx, bare, writeRun(bare, run, units), makeId);
    const next = moved && withFillers(ctx, layout, moved, makeId, rules, filler.id);
    if (next?.cabinets.some((c) => c.id === filler.id && c.config.width === widthMm)) return { layout: next, selectId: filler.id };
  }
  return null;
}

function swapAppliance(ctx: RoomContext, layout: LayoutDocument, { id, from, to }: Extract<KitchenEdit, { type: "appliance" }>, makeId: MakeId, rules: FillerRules): EditResult | null {
  const cabinet = layout.cabinets.find((c) => c.id === id);
  const hosted = new Map<string, readonly string[]>(hostedAppliances(layout));
  const mine = hosted.get(id) ?? [];
  if (!cabinet || from === to) return null;
  const models = (from === null ? missingAppliances(ctx, cabinet, mine) : mine.filter((a) => a === from)).flatMap((a) => alternatives(a, cabinet.config.width));
  if (!models.includes(to)) return null;
  hosted.set(id, from === null ? [...mine, to] : mine.map((a, i) => (i === mine.indexOf(from) ? to : a)));
  const bare = withoutFillers(layout);
  const changed = finishEdit(ctx, bare, bare, makeId, hosted);
  const next = changed && withFillers(ctx, layout, changed, makeId, rules);
  return next && hostedAppliances(next).get(id)?.includes(to) ? { layout: next, selectId: id } : null;
}

/** One change of the kitchen; fillers follow it, and a gap it opens is filled when a filler fits. */
export function editKitchen(ctx: RoomContext, layout: LayoutDocument, edit: KitchenEdit, makeId: MakeId = () => crypto.randomUUID(), rules: FillerRules = DEFAULT_FILLER_RULES): EditResult | null {
  return withClearWorktops<EditResult | null>(ctx, layout, (clear) => editCleared(ctx, clear, edit, makeId, rules), (made) => made?.layout ?? null, (made, next) => made && { ...made, layout: next });
}

function editCleared(ctx: RoomContext, layout: LayoutDocument, edit: KitchenEdit, makeId: MakeId, rules: FillerRules): EditResult | null {
  if (edit.type === "filler") {
    const added = addFiller(ctx, layout, edit, { rules, makeId });
    return added && { layout: withWorktops(ctx, added.layout, makeId), selectId: added.id };
  }
  if (edit.type === "panel") {
    const changed = setPanel(ctx, layout, edit, makeId);
    const next = changed && withWorktops(ctx, changed, makeId);
    return next && newLayoutIssues(validateLayout(ctx, layout), validateLayout(ctx, next)).length === 0 ? { layout: next, selectId: edit.id } : null;
  }
  if (edit.type === "appliance") return swapAppliance(ctx, layout, edit, makeId, rules);
  const filler = edit.type === "insert" ? undefined : layout.cabinets.find((c) => c.id === edit.id && isFillerItem(c));
  if (filler) {
    if (edit.type === "resize") return resizeFiller(ctx, layout, filler, edit.widthMm, makeId, rules);
    return edit.type === "remove" ? { layout: withWorktops(ctx, withoutItem(layout, filler.id), makeId), selectId: null } : null;
  }
  const result = editUnits(ctx, withoutFillers(layout), edit, makeId, rules);
  const next = result && withFillers(ctx, layout, result.layout, makeId, rules);
  return next ? { layout: next, selectId: result.selectId } : null;
}

function editUnits(ctx: RoomContext, layout: LayoutDocument, edit: Exclude<KitchenEdit, { type: "filler" | "appliance" | "panel" }>, makeId: MakeId, rules: FillerRules): EditResult | null {
  const runs = kitchenRuns(ctx, layout);
  if (edit.type === "insert") return "item" in edit ? insertItem(ctx, layout, runs, edit, makeId, rules) : insert(ctx, layout, runs, edit, makeId, rules);
  const found = findUnit(runs, edit.id);
  if (!found) return null;
  const { run, unit, index } = found;
  const done = (changed: LayoutDocument | null, selectId: string | null, keep: readonly string[] = selectId ? [selectId] : []): EditResult | null => {
    const result = changed && finishEdit(ctx, layout, changed, makeId);
    // Uppers that had to be hung again around the hood are other cabinets: that is not the change that was asked for.
    const lost = result && keep.some((id) => ![...result.cabinets, ...objectsOf(result)].some((x) => x.id === id));
    return result && !lost ? { layout: result, selectId } : null;
  };
  const reach = reachAt(ctx, layout, run, unit.s + unit.widthMm / 2);

  switch (edit.type) {
    case "remove":
      return done(withoutItem(layout, unit.id), null);
    case "count": {
      const config = layout.cabinets.find((c) => c.id === unit.id)?.config;
      if (!config || unit.kind !== "drawer") return null;
      if (!hasDrawerCount(config)) return null;
      const sections = config.sections.length === 1 ? [{ ...config.sections[0], drawerCount: edit.count, drawerWeights: null }] : [section({ front: "drawers", drawerCount: edit.count })];
      // Another number of drawers is another card of the library.
      const [from, to] = [componentOf(config), drawersComponent(edit.count, config.width)];
      const next = { ...config, sections, ...(from ? { component: to?.id } : {}) };
      const nameOf = (name: string) => (from && name === componentName(from, config.width) ? (to ? componentName(to, config.width) : moduleName("drawer", config.width)) : name);
      return done({ ...layout, cabinets: layout.cabinets.map((c) => (c.id === unit.id ? { ...c, name: nameOf(c.name), config: next } : c)) }, unit.id);
    }
    case "resize": {
      if (!reach || !canBeWide(unit, edit.widthMm)) return null;
      const units = arrange(run.units.map((u) => (u.id === unit.id ? { ...u, widthMm: edit.widthMm } : u)), index, unit.widthMm, reach, edit.edge);
      return done(units && writeRun(layout, run, units), unit.id);
    }
    case "kind": {
      if (!reach || !canChangeKind(unit.kind) || unit.kind === edit.kind) return null;
      const [min, max] = widthLimits(edit.kind);
      const id = unit.kind === "dishwasher" || edit.kind === "dishwasher" ? makeId() : unit.id;
      const next: Unit = { s: unit.s, id, kind: edit.kind, widthMm: Math.min(max, Math.max(min, unit.widthMm)) };
      const units = arrange(run.units.map((u) => (u === unit ? next : u)), index, unit.widthMm, reach);
      if (!units) return null;
      const old = layout.cabinets.find((c) => c.id === unit.id);
      let swapped = withItem(ctx, withoutItem(layout, unit.id), run, units[index], rules);
      if (old) swapped = { ...swapped, cabinets: swapped.cabinets.map((c) => (c.id === id ? keepLook(c, old) : c)) };
      return done(writeRun(swapped, run, units), id);
    }
    case "duplicate": {
      const at = edit.toIndex ?? index + 1;
      if (!canDuplicate(unit) || at < 0 || at > run.units.length) return null;
      const beside = run.units[Math.max(0, at - 1)];
      const room = reachAt(ctx, layout, run, beside.s + beside.widthMm / 2);
      if (!room) return null;
      const copy: Unit = { ...unit, id: makeId(), s: at === 0 ? beside.s : unitEnd(beside) };
      const units = arrange([...run.units.slice(0, at), copy, ...run.units.slice(at)], at, 0, room);
      const source = layout.cabinets.find((c) => c.id === unit.id)!;
      return done(units && writeRun(withItem(ctx, layout, run, units[at], rules, source), run, units), copy.id);
    }
    case "move": {
      const ids = new Set([unit.id, ...(edit.ids ?? [])]);
      const corners = cornersOf(layout);
      const units = reordered(run.units, ids, edit.toIndex, blockedOn(ctx, layout, run), run.frame.lengthMm, corners);
      const moved = units && writeRun(layout, run, units);
      const mine = run.units.filter((u) => ids.has(u.id)).map((u) => u.id);
      if (!moved || !edit.uppers) return done(moved, unit.id, mine);

      const above = new Set(edit.uppers.ids);
      const upper = runs.find((r) => r.level === "upper" && r.units.some((u) => above.has(u.id)));
      if (!upper) return null;
      const hanging = upper.units.map((u) => u.id);
      const together = (placed: Unit[] | null) => done(placed && writeRun(moved, upper, placed), unit.id, [...mine, ...hanging]);
      // With the uppers out of its way the hood already hangs where it goes with the hob.
      const bare = withAppliances(ctx, layout, { ...moved, cabinets: moved.cabinets.filter((c) => !hanging.includes(c.id)) }, makeId);
      const [before, after] = [layout, { ...moved, objects: bare.objects }].map((l) => blockedOn(ctx, l, upper));
      const way = wayOf(before, after);
      // Pushed by the hood, no cabinet may end up behind the end of the rows, past a tall unit or a window.
      const end = way ? Math.max(...[...upper.units, ...units].map(unitEnd)) : upper.frame.lengthMm;
      const asAsked = together(reordered(upper.units, above, edit.uppers.toIndex, after, end, corners));
      if (asAsked) return asAsked;
      const alone = done(moved, unit.id, mine);
      const placeIn = (l: LayoutDocument, id: string) => JSON.stringify(l.cabinets.find((c) => c.id === id)?.placement);
      const inTheWay = alone && hanging.some((id) => placeIn(alone.layout, id) !== placeIn(layout, id));
      // Only cabinets beside the hood, with nothing hanging in between, make way for it. The others go where they were sent, or nothing moves.
      const between = (x: Unit, u: Unit, [from, to]: Interval) => (x.s >= unitEnd(u) - TOUCH_MM && x.s < from - TOUCH_MM) || (unitEnd(x) <= u.s + TOUCH_MM && unitEnd(x) > to + TOUCH_MM);
      const beside = (u: Unit) => way !== null && !upper.units.some((x) => between(x, u, way));
      const makesWay = inTheWay && upper.units.every((u) => !above.has(u.id) || beside(u));
      if (!alone || (!makesWay && !standAt(upper.units, above, edit.uppers.toIndex))) return null;
      return (inTheWay && way && together(passedBy(upper.units, way, after, corners))) || alone;
    }
    case "lift":
      return done(run.level === "upper" ? liftUppers(ctx, layout, unit.id, edit.elevationMm) : null, unit.id, upperRowOf(layout, unit.id).map((c) => c.id));
  }
}

/** Front and body materials and the edging stay when only the kind of a cabinet changes. */
function keepLook(cabinet: PlacedCabinet, old: PlacedCabinet): PlacedCabinet {
  const { cabinetMaterial, materials, edgeBanding } = old.config;
  const colors = { ...old.config.colors };
  delete colors.handle;
  if (cabinet.config.colors.handle) colors.handle = cabinet.config.colors.handle;
  return { ...cabinet, config: { ...cabinet.config, cabinetMaterial, materials, edgeBanding, colors } };
}

function insert(ctx: RoomContext, layout: LayoutDocument, runs: KitchenRun[], edit: Extract<KitchenEdit, { type: "insert"; kind: unknown }>, makeId: MakeId, rules: FillerRules): EditResult | null {
  const run = runs.find((r) => r.key === edit.runKey);
  if (!run) return null;
  const reach = reachAt(ctx, layout, run, edit.s + 1);
  if (!reach) return null;
  const widthMm = edit.kind === "dishwasher" ? DISHWASHER_WIDTH_MM : edit.widthMm;
  const unit: Unit = { id: makeId(), kind: edit.kind, s: edit.s, widthMm };
  const at = run.units.filter((u) => u.s + u.widthMm / 2 < edit.s + 1).length;
  const units = arrange([...run.units.slice(0, at), unit, ...run.units.slice(at)], at, 0, reach);
  if (!units) return null;
  const next = finishEdit(ctx, layout, writeRun(withItem(ctx, layout, run, units[at], rules), run, units), makeId);
  return next ? { layout: next, selectId: unit.id } : null;
}

/** A cabinet of the library at `s`, also on a wall where nothing stands yet. */
function insertItem(ctx: RoomContext, layout: LayoutDocument, runs: KitchenRun[], edit: Extract<KitchenEdit, { item: unknown }>, makeId: MakeId, rules: FillerRules): EditResult | null {
  const { item } = edit;
  const key = rowKey(edit.runKey, item);
  const level = itemLevel(item);
  const known = runs.find((r) => r.key === key);
  const wall = ctx.frames.map(wallRunFrame).find((f) => key === `${f.wallId}:${level}`);
  const frame = known?.frame ?? wall;
  if (!frame || (frame.wallId === null && !fitsIsland(item))) return null;
  // A dishwasher alone belongs to no row: it could not be picked or moved.
  if (isDishwasher(item) && !known) return null;
  const run: KitchenRun = known ?? { key, level, frame, units: [] };
  if (isDishwasher(item)) return insert(ctx, layout, [run], { type: "insert", runKey: key, s: edit.s, widthMm: DISHWASHER_WIDTH_MM, kind: "dishwasher" }, makeId, rules);

  const atEnd = edit.s + 1 > frame.lengthMm / 2;
  const id = makeId();
  const lCorner = (cabinet: PlacedCabinet) => {
    const placed = withLCorner(ctx, layout, run, cabinet);
    const next = placed && finishEdit(ctx, layout, placed, makeId);
    return next?.cabinets.some((c) => c.id === id) ? { layout: next, selectId: id } : null;
  };
  const made = makeItem(ctx, layout, item, id, frame, rules, atEnd ? "right" : "left");
  if (!made) return null;
  const { config, name, elevationMm } = made;
  if (isLCorner(config)) return lCorner(placedCabinet(config, name, placementAt(frame, atEnd ? frame.lengthMm - config.width : 0, elevationMm)));
  const row = { ...run, span: { bottomMm: elevationMm, topMm: elevationMm + config.height } };
  const corner = config.blindCorner !== null;
  const s = corner ? (atEnd ? frame.lengthMm - config.width : 0) : edit.s;
  const reach = reachAt(ctx, layout, row, corner ? s + config.width / 2 : s + 1);
  if (!reach) return null;
  const widths = componentOf(config)?.widths;
  const kind = kindOf(config) as Unit["kind"];
  const unit: Unit = { id, kind, s, widthMm: config.width, ...(widths ? { widths } : {}), ...(config.type === "wall_corner" ? { corner: true as const } : {}) };
  const at = corner ? (atEnd ? run.units.length : 0) : run.units.filter((u) => u.s + u.widthMm / 2 < s + 1).length;
  const units = arrange([...run.units.slice(0, at), unit, ...run.units.slice(at)], at, corner ? config.width : 0, reach);
  if (!units || (corner && units[at].s !== s)) return null;
  const added = { ...layout, cabinets: [...layout.cabinets, placedCabinet(config, name, placementAt(frame, units[at].s, elevationMm))] };
  const next = finishEdit(ctx, layout, writeRun(added, run, units), makeId);
  return next?.cabinets.some((c) => c.id === id) ? { layout: next, selectId: id } : null;
}
