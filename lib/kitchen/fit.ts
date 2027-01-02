import { isFiller } from "@/engines/cabinet";
import { roomContext, validateLayout, type RoomContext } from "@/features/furniture/layout/collision";
import { objectsOf } from "@/features/furniture/layout/objects";
import { categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import type { RoomDocument } from "@/features/rooms/types";
import type { Accent, KitchenTemplate, TemplateModule, UpperStyle } from "@/lib/templates/types";

import { BASE_BOX_MM, cornerOffset, kindOf, kitchenConfig, placedCabinet, templateModuleName, upperCornerOffset, UPPER_CORNER_OFFSET_MM, WORKTOP_THICKNESS_MM } from "./cabinets";
import { applyFinishes, FRONT_FINISHES, withHandle } from "./finishes";
import { DEFAULT_FILLER_RULES, type FillerRules } from "./filler-rules";
import { fillerPlaces, fillGaps } from "./fillers";
import { STANDARD_LEG_MM } from "./leg-limits";
import { withEdging } from "./new-cabinets";
import { fitBadge, fitChanges, fitModules, type FitChange, type FitModule } from "./fit-changes";
import { planIsland, RUN_DEPTH_MM, WALKWAY_MM, type IslandPlan } from "./fit-island";
import { isFailure, planRun, waterPoints, type PlanContext, type RunFailure, type RunPlan } from "./fit-run";
import { defaultAppliances, dishwasherAt, EXTRACTOR_HOB, DISHWASHER_ID, HOBS, hostedAppliances, withAppliances, withWorktops, type MakeId } from "./fittings";
import { FIT_LABELS } from "./labels";
import { wallLetter } from "./room-shapes";
import { paintFronts } from "./paint";
import { freeFrame, placementAt, pointAt } from "./run-frame";
import { withClearWorktops } from "./on-worktop";
import { SEAT_DEPTH_MM, seatsAtIslands, withSeats } from "./seats";
import { planUppers, type UpperOptions } from "./uppers";
import { assignments, modulesFor, runRequest, sidesOf, wallSets, type Pins, type WallSet, type WallSide } from "./wall-sets";

export type FitOptions = {
  makeId?: MakeId;
  /** Walls chosen for the sink, the hob and the fridge. */
  pins?: Pins;
  /** Only this wall may be the main one. */
  mainWallId?: string;
  /** Keep the sink where the template has it. */
  ignoreWater?: boolean;
  /** Layout being replaced: its tables, lamps and other objects stay. */
  current?: LayoutDocument;
  /** Workshop rules for fillers. */
  fillers?: FillerRules;
};

export type KitchenFit = { ok: true; layout: LayoutDocument; changes: FitChange[]; modules: FitModule[]; badge: string; exact: boolean };
export type KitchenNoFit = { ok: false; reason: string };

export type FitPlan = { set: WallSet; plans: Partial<Record<WallSide, RunPlan>>; island: IslandPlan | null; uppers: Map<WallSide, UpperStyle>; moves: number };

const MOVED_WALL_COST = 120;
/** Shortest legs that still take a plinth: base cabinets may be lowered this far for a window. */
const LOWEST_BASE_MM = 840;

/** The worktop of an island with seats reaches this far behind its cabinets, for the knees. */
const SEAT_OVERHANG_MM = 300;

/** Base cabinet height that puts the worktop just under the lowest window it can still fit under. */
export function baseHeightFor(doc: RoomDocument, legHeightMm = STANDARD_LEG_MM): number {
  const sills = doc.openings.filter((o) => o.type === "window").map((o) => o.sillHeightMm - WORKTOP_THICKNESS_MM);
  return Math.min(BASE_BOX_MM + legHeightMm, ...sills.filter((h) => h >= LOWEST_BASE_MM));
}

/** The hob of an island kitchen stands on the island, so no wall can be chosen for it. */
export const hasWallHob = (template: KitchenTemplate) => template.runs.some((r) => r.side !== "island" && r.modules.some((m) => m.role === "hob"));

type Failure = { reason: string; missingMm: number };

function describe(doc: RoomDocument, f: RunFailure, offsetMm: number): Failure {
  if (f.reason === "corner") return { reason: FIT_LABELS.noCorner, missingMm: 5000 };
  if (f.reason === "tall") return { reason: FIT_LABELS.noTall, missingMm: 4000 };
  return { reason: FIT_LABELS.noRoomFor(wallLetter(doc.walls, f.frame.wallId!), f.needMm + offsetMm, f.haveMm + offsetMm), missingMm: f.needMm - f.haveMm };
}

function choosePlan(p: PlanContext, template: KitchenTemplate, options: FitOptions): FitPlan | Failure {
  const { ctx } = p;
  const islandRun = template.runs.find((r) => r.side === "island");
  let best: { plan: FitPlan; cost: number } | null = null;
  let closest: Failure | null = null;
  const fail = (f: Failure) => {
    if (!closest || f.missingMm < closest.missingMm) closest = f;
  };
  const cache = new Map<string, RunPlan | RunFailure>();

  const sets = wallSets(ctx, template.shape);
  for (const set of sets) {
    if (options.mainWallId && set.main.wallId !== options.mainWallId) continue;
    const arms = (set.left ? 1 : 0) + (set.right ? 1 : 0);
    const needBetween = arms * RUN_DEPTH_MM + WALKWAY_MM;
    if (template.shape === "u" && set.main.lengthMm < needBetween) {
      fail({ reason: FIT_LABELS.noWalkway(needBetween), missingMm: needBetween - set.main.lengthMm });
      continue;
    }
    const island = islandRun ? planIsland(ctx, set.main, islandRun.modules, islandRun.seats ? SEAT_OVERHANG_MM + SEAT_DEPTH_MM : 0) : null;
    if (island && "reason" in island) {
      fail({ reason: island.reason, missingMm: island.needMm - island.haveMm });
      continue;
    }
    const { modules, uppers } = modulesFor(template.runs, set);
    for (const variant of assignments(modules, set, options.pins ?? {})) {
      const plans: FitPlan["plans"] = {};
      let cost = variant.moves * MOVED_WALL_COST;
      let ok = true;
      for (const side of sidesOf(set)) {
        const request = runRequest(set, side, variant.modules[side] ?? [], cornerOffset(p.fillers?.cornerMm ?? DEFAULT_FILLER_RULES.cornerMm));
        // A mirrored L has the same numbers on the same wall, but its corner at the other end.
        const key = `${request.frame.wallId}|${side}|${request.mustTouch.start}|${request.mustTouch.end}|${request.modules.map((m) => `${m.templateIndex}${m.role}`).join(",")}`;
        const plan = cache.get(key) ?? planRun(p, request);
        cache.set(key, plan);
        if (isFailure(plan)) {
          fail(describe(ctx.doc, plan, side === "main" ? 0 : request.frame.lengthMm - (request.toMm - request.fromMm)));
          ok = false;
          break;
        }
        plans[side] = plan;
        cost += plan.cost;
      }
      if (ok && (!best || cost < best.cost)) best = { plan: { set, plans, island, uppers, moves: variant.moves }, cost };
    }
  }
  const pinned = Object.values(options.pins ?? {}).some(Boolean);
  return best?.plan ?? closest ?? { reason: sets.length > 0 && pinned ? FIT_LABELS.pinsApart : FIT_LABELS.noWall, missingMm: 0 };
}

function buildBase(ctx: RoomContext, plan: FitPlan, template: KitchenTemplate, baseHeightMm: number, rules: FillerRules, makeId: MakeId, layout: LayoutDocument) {
  const cabinets: PlacedCabinet[] = [];
  const objects = [...objectsOf(layout)];
  const hosted = new Map<string, readonly string[]>();
  const byItem = new Map<object, string>();
  const common = { baseHeightMm, cornerOffsetMm: cornerOffset(rules.cornerMm), ceilingMm: ctx.doc.ceilingHeightMm, legHeightMm: rules.newCabinets?.legHeightMm };
  const add = (module: TemplateModule, widthMm: number, placement: PlacedCabinet["placement"], item: object, cornerSide?: "left" | "right") => {
    const { role, component } = module;
    const id = makeId();
    byItem.set(item, id);
    if (role === "dishwasher") {
      objects.push(dishwasherAt(id, placement));
      return;
    }
    const cabinet = placedCabinet(withHandle(kitchenConfig(role, id, widthMm, { ...common, cornerSide }, component), template.handle), templateModuleName(module, widthMm), placement);
    cabinets.push(cabinet);
    hosted.set(id, role === "cooktop" ? [EXTRACTOR_HOB] : defaultAppliances(ctx, cabinet));
  };
  for (const side of sidesOf(plan.set)) {
    const run = plan.plans[side]!;
    run.items.forEach((item, i) => add(item, item.widthMm, placementAt(run.frame, item.s), item, i === 0 ? "left" : "right"));
  }
  for (const item of plan.island?.items ?? []) add(item.module, item.widthMm, placementAt(plan.island!.frame, item.s), item);
  return { layout: { ...layout, cabinets, objects }, hosted, byItem };
}

/** Upper cabinet options of a side: the main wall takes the corner, the neighbours start after it. */
export function upperOptions(set: WallSet, uppers: Pick<ReadonlyMap<WallSide, UpperStyle>, "has">, side: WallSide, cornerOffsetMm = UPPER_CORNER_OFFSET_MM): UpperOptions {
  const main = uppers.has("main");
  if (side === "left") return { insetEndMm: main ? cornerOffsetMm : 0 };
  if (side === "right") return { insetStartMm: main ? cornerOffsetMm : 0 };
  const left = Boolean(set.left) && uppers.has("left");
  const right = Boolean(set.right) && uppers.has("right");
  return { cornerAt: left && right ? "both" : left ? "start" : right ? "end" : null, cornerOffsetMm };
}

/**
 * Puts a ready-made kitchen into a room: chooses the walls, the order and the widths, and explains what changed.
 * Openings and fixed points come with the room document. The same input always gives the same kitchen.
 */
export function fitTemplateToRoom(template: KitchenTemplate, room: RoomDocument, options: FitOptions = {}): KitchenFit | KitchenNoFit {
  const { current } = options;
  if (!current) return fitCleared(template, room, options);
  return withClearWorktops<KitchenFit | KitchenNoFit>(
    roomContext(room),
    current,
    (clear) => fitCleared(template, room, { ...options, current: clear }),
    (fit) => (fit.ok ? fit.layout : null),
    (fit, layout) => ({ ...fit, layout }),
  );
}

function fitCleared(template: KitchenTemplate, room: RoomDocument, options: FitOptions): KitchenFit | KitchenNoFit {
  if (room.walls.length < 3) return { ok: false, reason: FIT_LABELS.noWall };
  if (options.pins?.hob && !hasWallHob(template)) return { ok: false, reason: FIT_LABELS.hobOnIsland };
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const ctx = roomContext(room);
  const rules = options.fillers ?? DEFAULT_FILLER_RULES;
  const legHeightMm = rules.newCabinets?.legHeightMm ?? STANDARD_LEG_MM;
  const baseHeightMm = baseHeightFor(room, legHeightMm);
  const plan = choosePlan({ ctx, baseHeightMm, water: waterPoints(ctx), ignoreWater: options.ignoreWater ?? false, fillers: rules }, template, options);
  if ("reason" in plan) return { ok: false, reason: plan.reason };

  const empty: LayoutDocument = { projectId: room.projectId, roomId: room.id, cabinets: [], countertops: [], objects: keptObjects(ctx, options.current), materialDefaults: { ...options.current?.materialDefaults } };
  const built = buildBase(ctx, plan, template, baseHeightMm, rules, makeId, empty);
  let layout = withWorktops(ctx, fillGaps(ctx, built.layout, { rules, makeId }), makeId);
  layout = withAppliances(ctx, layout, layout, makeId, built.hosted);

  const count = (ignoreOpenings: boolean) =>
    sidesOf(plan.set)
      .filter((side) => plan.uppers.has(side))
      .reduce((acc, side) => ({ ...acc, cabinets: [...acc.cabinets, ...planUppers(ctx, acc, plan.set[side]!, makeId, { ...upperOptions(plan.set, plan.uppers, side, upperCornerOffset(rules.cornerMm)), style: plan.uppers.get(side), ignoreOpenings })] }), layout);
  const withUppers = count(false);
  const nominalUppers = count(true).cabinets.length - layout.cabinets.length;
  layout = applyFinishes(
    { ...withUppers, cabinets: withUppers.cabinets.map((c) => ({ ...c, config: withEdging(withHandle(c.config, template.handle), rules.newCabinets) })) },
    { fronts: template.fronts, worktop: template.worktop },
  );

  const islandIds = new Set((plan.island?.items ?? []).map((item) => built.byItem.get(item)!));
  layout = withIslandSeats(ctx, layout, plan, template, islandIds, makeId);
  const fitting = withoutProblems(ctx, layout);
  // A window low over the worktop can leave no place for the hob.
  if (!fitting || !objectsOf(fitting).some((o) => HOBS.includes(o.catalogId))) return { ok: false, reason: FIT_LABELS.noPlace };
  const valid = template.accent ? withAccent(fitting, template.accent, islandIds) : fitting;
  // The upper row is only known now.
  const checked = fillGaps(ctx, valid, { rules, makeId });
  const uppers = checked.cabinets.filter((c) => kindOf(c.config) === "upper").length;
  const info = { doc: room, plan, template, idOf: (item: object) => built.byItem.get(item)!, removedUppers: Math.max(0, nominalUppers - uppers), uppers, loweredMm: BASE_BOX_MM + legHeightMm - baseHeightMm };
  const changes = fitChanges(info, fillerPlaces(ctx, checked));
  return { ok: true, layout: checked, changes, modules: fitModules(info), ...fitBadge(info, changes) };
}

/** The second colour, on the cabinets it is meant for. */
function withAccent(layout: LayoutDocument, { fronts, on }: Accent, islandIds: ReadonlySet<string>): LayoutDocument {
  const ids = layout.cabinets.filter((c) => (on === "island" ? islandIds.has(c.id) : on === "upper" ? kindOf(c.config) === "upper" : categoryOf(c.config) === "tall")).map((c) => c.id);
  return paintFronts(layout, ids, FRONT_FINISHES.find((f) => f.id === fronts)!.materialId);
}

/** A deeper worktop behind the island, with chairs along it. */
function withIslandSeats(ctx: RoomContext, layout: LayoutDocument, { island }: FitPlan, template: KitchenTemplate, islandIds: ReadonlySet<string>, makeId: MakeId): LayoutDocument {
  const seats = template.runs.find((r) => r.side === "island")?.seats;
  if (!island || !seats) return layout;
  const countertops = layout.countertops.map((t) => (t.cabinetIds.some((id) => islandIds.has(id)) ? { ...t, overhang: { ...t.overhang, back: SEAT_OVERHANG_MM } } : t));
  const length = island.items.reduce((sum, i) => sum + i.widthMm, 0);
  // The back line of the island, seen from behind.
  const rear = freeFrame(pointAt(island.frame, length), island.frame.rotationDeg + 180, length);
  return withSeats(ctx, { ...layout, countertops }, rear, SEAT_OVERHANG_MM, seats, makeId);
}

/** Furniture and lamps of the old layout; appliances and the chairs of its island belong to the kitchen and are placed again. */
export function keptObjects(ctx: RoomContext, current: LayoutDocument | undefined) {
  if (!current) return [];
  const hosted = new Set([...hostedAppliances(current).values()].flat());
  const seats = seatsAtIslands(ctx, current);
  return objectsOf(current).filter((o) => o.catalogId !== DISHWASHER_ID && !hosted.has(o.catalogId) && !seats.has(o.id));
}

/** Leaves out upper cabinets, fillers and loose objects that are in the way; null when the kitchen itself does not fit. */
function withoutProblems(ctx: RoomContext, layout: LayoutDocument): LayoutDocument | null {
  const uppers = new Set(layout.cabinets.filter((c) => c.config.type.startsWith("wall_") || isFiller(c.config)).map((c) => c.id));
  let next = layout;
  for (let round = 0; round < 10; round++) {
    const issues = validateLayout(ctx, next);
    if (issues.length === 0) return next;
    const involved = issues.flatMap((i) => i.key.split(":"));
    const loose = involved.find((id) => uppers.has(id) && next.cabinets.some((c) => c.id === id)) ?? involved.find((id) => objectsOf(next).some((o) => o.id === id && o.catalogId !== DISHWASHER_ID));
    if (!loose) return null;
    next = { ...next, cabinets: next.cabinets.filter((c) => c.id !== loose), objects: objectsOf(next).filter((o) => o.id !== loose) };
  }
  return null;
}

