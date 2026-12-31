import { createDefaultConfig, FILLER_WIDTH_RANGE, resolveFinishColor, resolveMaterialId, type CabinetCategory, type CabinetConfig, type CabinetTypeId, type MaterialSlot } from "@/engines/cabinet";
import { stableStringify } from "@/engines/manufacturing";
import { validateItem, type RoomContext } from "@/features/furniture/layout/collision";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";

import { placedCabinet } from "./cabinets";
import { classifyGap, DEFAULT_FILLER_RULES, type FillerRules } from "./filler-rules";
import type { MakeId } from "./fittings";
import { FILLER_LABELS as L } from "./labels";
import { wallLetter } from "./room-shapes";
import { inwardOf, placementAt } from "./run-frame";
import { gapsOf, gapWidth, isClosed, isFillerItem, isTallKind, kitchenRuns, unitEnd, type Gap } from "./units";

/*
 * Fillers of a kitchen: every gap at a wall, in a corner or between cabinets that is wide enough gets a strip that is
 * made like any other part. A filler follows the cabinet next to it (height, front material), so it is worked out again
 * after every change instead of being edited by hand.
 */

const TYPES: Record<CabinetCategory, CabinetTypeId> = { base: "base_filler", wall: "wall_filler", tall: "tall_filler" };

export type FillerOptions = {
  rules?: FillerRules;
  makeId: MakeId;
  /** The room as it was before, when the walls changed. */
  roomBefore?: RoomContext;
};

export const withoutFillers = (layout: LayoutDocument): LayoutDocument =>
  layout.cabinets.some(isFillerItem) ? { ...layout, cabinets: layout.cabinets.filter((c) => !isFillerItem(c)) } : layout;

export const kitchenGaps = (ctx: RoomContext, layout: LayoutDocument): Gap[] => kitchenRuns(ctx, layout).flatMap((r) => gapsOf(ctx, layout, r));

export const isCorner = (g: Pick<Gap, "start" | "end">) => g.start === "corner" || g.end === "corner";

/** A strip can close it: no door or obstacle beside it, and a width that can be made. */
export const canFill = (g: Gap) => !g.open && gapWidth(g) >= FILLER_WIDTH_RANGE[0] && gapWidth(g) <= FILLER_WIDTH_RANGE[1];

/** The cabinet a filler belongs to; a dishwasher has no front material of its own, so the next cabinet counts. */
function neighbourOf(layout: LayoutDocument, gap: Gap): PlacedCabinet | null {
  const units = gap.run.units
    .filter((u) => u.kind !== "dishwasher")
    .map((u) => ({ u, distance: Math.max(gap.from - unitEnd(u), u.s - gap.to, 0) }))
    .sort((a, b) => a.distance - b.distance);
  const beside = units.filter((x) => x.u.id === gap.left?.id || x.u.id === gap.right?.id);
  const low = (list: typeof units) => list.find((x) => !isTallKind(x.u.kind));
  const dishwasher = gap.left?.kind === "dishwasher" || gap.right?.kind === "dishwasher";
  const unit = (low(beside) ?? (dishwasher ? low(units) : undefined) ?? beside[0] ?? units[0])?.u;
  return layout.cabinets.find((c) => c.id === unit?.id) ?? null;
}

export const frontSlot = (config: CabinetConfig): MaterialSlot =>
  config.sections.some((s) => s.front === "doors" || s.front === "flap") ? "door" : config.sections.some((s) => s.front === "drawers") ? "drawerFront" : "front";

/** Board width on the saw list: the gap plus what is cut off along the wall. */
export const fillerCutWidth = (config: CabinetConfig) => config.width + (config.filler?.kind === "wall" && config.filler.side !== "between" ? config.filler.scribe : 0);

export function makeFiller(ctx: RoomContext, layout: LayoutDocument, gap: Gap, id: string, rules: FillerRules = DEFAULT_FILLER_RULES): PlacedCabinet | null {
  const neighbour = neighbourOf(layout, gap);
  if (!neighbour || !gap.run.frame.wallId) return null;
  const source = neighbour.config;
  const base = createDefaultConfig(TYPES[categoryOf(source)], id);
  const corner = isCorner(gap);
  // Next to a tall unit (or between two cabinets) there is no wall to cut to.
  const side = gap.end === "unit" && (gap.start === "wall" || gap.start === "corner") ? "left" : gap.start === "unit" && (gap.end === "wall" || gap.end === "corner") ? "right" : "between";
  const slot = frontSlot(source);
  const colors = { front: resolveFinishColor(source, slot), body: resolveFinishColor(source, "body") };
  const config: CabinetConfig = {
    ...base,
    profileId: source.profileId,
    width: gapWidth(gap),
    height: source.height,
    depth: source.depth,
    boardThickness: source.boardThickness,
    backThickness: source.backThickness,
    frontThickness: source.frontThickness,
    frontMounting: source.frontMounting,
    base: { ...source.base },
    edgeBanding: { ...source.edgeBanding },
    filler: { kind: corner ? "corner" : "wall", side, scribe: rules.scribeMm, battenWidth: rules.battenMm },
    cabinetMaterial: source.cabinetMaterial,
    materials: { ...base.materials, front: resolveMaterialId(source, slot), body: resolveMaterialId(source, "body"), edgeBanding: source.materials.edgeBanding },
    colors: { ...(colors.front ? { front: colors.front } : {}), ...(colors.body ? { body: colors.body } : {}) },
  };
  const { frame, level } = gap.run;
  const name = L.name({ wall: wallLetter(ctx.doc.walls, frame.wallId!), upper: level === "upper", place: corner ? "corner" : side === "between" ? "between" : "wall", widthMm: fillerCutWidth(config) });
  const { xMm, yMm, elevationMm } = neighbour.placement;
  return placedCabinet(config, name, placementAt(frame, gap.from, elevationMm, inwardOf(frame, { x: xMm, y: yMm })));
}

/** The same place in the kitchen before and after a change: the same end of a row, or beside the same cabinet. */
const sameSpot = (a: Gap, b: Gap) =>
  a.run.key === b.run.key && a.start === b.start && a.end === b.end && (a.start !== "unit" || a.end !== "unit" || a.left?.id === b.left?.id || a.right?.id === b.right?.id);

const unchanged = (a: PlacedCabinet, b: PlacedCabinet) => a.name === b.name && stableStringify([a.placement, a.config]) === stableStringify([b.placement, b.config]);

type RefitOptions = FillerOptions & {
  /** Also fill gaps that were not there before; one the user left open on purpose stays open. */
  fill: boolean;
  /** This filler keeps its place whatever its width. */
  keepId?: string;
};

/** The fillers of `before` worked out again for the cabinets of `after`; one whose gap closed is taken out. */
export function refitFillers(ctx: RoomContext, before: LayoutDocument | null, after: LayoutDocument, { rules = DEFAULT_FILLER_RULES, makeId, fill, keepId, roomBefore = ctx }: RefitOptions): LayoutDocument {
  if (!fill && !before?.cabinets.some(isFillerItem) && !after.cabinets.some(isFillerItem)) return after;
  const bare = withoutFillers(after);
  const old = before ? kitchenGaps(roomBefore, before) : [];
  const fillers = new Map<string, PlacedCabinet>();
  const put = (gap: Gap, id: string, previous: PlacedCabinet[] = []) => {
    const made = makeFiller(ctx, bare, gap, id, rules);
    if (!made || validateItem(ctx, { ...bare, cabinets: [...bare.cabinets, made] }, id).length > 0) return;
    fillers.set(id, previous.find((p) => unchanged(p, made)) ?? made);
  };
  for (const gap of kitchenGaps(ctx, after)) {
    if (!canFill(gap)) continue;
    const was = old.find((g) => sameSpot(g, gap));
    const makeable = classifyGap(gapWidth(gap), rules) === "filler";
    const filler = [was?.filler, gap.filler].find((f) => f && !fillers.has(f.id));
    if (filler) {
      const current = gap.filler?.id === filler.id ? gap.filler : filler;
      // Someone asked for a wide one, or for exactly this width.
      const chosen = classifyGap(filler.config.width, rules) === "wide" || [filler, current].some((f) => f.config.width === gapWidth(gap));
      if (makeable || chosen || filler.id === keepId) put(gap, filler.id, [filler, current]);
    } else if (fill && makeable && !(was && classifyGap(gapWidth(was), rules) === "filler")) put(gap, makeId());
  }
  const present = new Set(after.cabinets.map((c) => c.id));
  const cabinets = after.cabinets.flatMap((c) => (isFillerItem(c) ? (fillers.get(c.id) ?? []) : c));
  cabinets.push(...[...fillers.values()].filter((f) => !present.has(f.id)));
  return cabinets.length === after.cabinets.length && cabinets.every((c, i) => c === after.cabinets[i]) ? after : { ...after, cabinets };
}

/** For the furniture editor: fillers follow the cabinets, but only the ones that are there; none is added or brought back. */
export function followFillers(ctx: RoomContext, before: LayoutDocument, after: LayoutDocument, options: FillerOptions): LayoutDocument {
  const present = new Set(after.cabinets.map((c) => c.id));
  const kept = { ...before, cabinets: before.cabinets.filter((c) => !isFillerItem(c) || present.has(c.id)) };
  const next = refitFillers(ctx, kept, after, { ...options, fill: false });
  const rest = (l: LayoutDocument) => [l.countertops, l.objects, l.materialDefaults, ...l.cabinets];
  const [a, b] = [rest(before), rest(next)];
  // An edit of a filler that the cabinet beside it overrules changes nothing.
  return a.length === b.length && a.every((x, i) => x === b[i]) ? before : next;
}

/** Fillers for every gap that takes one. */
export const fillGaps = (ctx: RoomContext, layout: LayoutDocument, options: FillerOptions) => refitFillers(ctx, null, layout, { ...options, fill: true });

export type FillerPlace = { filler: PlacedCabinet; wall: string; corner: boolean; upper: boolean };

/** The fillers of the kitchen with their place, lower ones first. */
export const fillerPlaces = (ctx: RoomContext, layout: LayoutDocument): FillerPlace[] =>
  kitchenGaps(ctx, layout)
    .flatMap((g) => (g.filler ? [{ filler: g.filler, wall: wallLetter(ctx.doc.walls, g.run.frame.wallId!), corner: isCorner(g), upper: g.run.level === "upper" }] : []))
    .sort((a, b) => Number(a.upper) - Number(b.upper));

/** One filler in one gap, also in a wide one. */
export function addFiller(ctx: RoomContext, layout: LayoutDocument, at: { runKey: string; s: number }, { rules, makeId }: FillerOptions): { layout: LayoutDocument; id: string } | null {
  const gap = kitchenGaps(ctx, layout).find((g) => g.run.key === at.runKey && Math.abs(g.from - at.s) <= 1);
  if (!gap || isClosed(gap) || !canFill(gap)) return null;
  const filler = makeFiller(ctx, layout, gap, gap.filler?.id ?? makeId(), rules);
  if (!filler) return null;
  const next = { ...layout, cabinets: [...layout.cabinets.filter((c) => c.id !== filler.id), filler] };
  return validateItem(ctx, next, filler.id).length ? null : { layout: next, id: filler.id };
}

/** Kitchens from before fillers were parts: no cabinet carries the marker yet. */
export const needsFillerUpgrade = (layout: LayoutDocument) => layout.cabinets.length > 0 && layout.cabinets.every((c) => c.config.fillersVersion === undefined);

/**
 * Turns the gaps of such a kitchen into fillers, once: every cabinet is marked, so a filler deleted later stays away.
 * `marked` is the same kitchen without them, for undo; `filled` is the same object when there is nothing to fill.
 */
export function upgradeFillers(ctx: RoomContext, layout: LayoutDocument, options: FillerOptions): { marked: LayoutDocument; filled: LayoutDocument } | null {
  if (!needsFillerUpgrade(layout)) return null;
  const marked = { ...layout, cabinets: layout.cabinets.map((c) => ({ ...c, config: { ...c.config, fillersVersion: 1 as const } })) };
  return { marked, filled: fillGaps(ctx, marked, options) };
}
