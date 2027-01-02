import { isFiller, isLCorner } from "@/engines/cabinet";
import { dot, normalizeDegrees } from "@/features/rooms/calculations/geometry";
import { KITCHEN_WORDS } from "@/lib/kitchen/labels";

import { objectBox, objectsOf } from "./objects";
import { categoryOf, frame, localToPlan, rowBox, roundPlacement, secondArmBox } from "./placement";
import type { Countertop, CountertopOverhang, LayoutDocument, PlacedCabinet, PlanBox } from "./types";

/*
 * Countertops are generated from the base cabinet arrangement: base cabinets with the same orientation, back line and
 * top height that touch (within the cabinet spacing) form a run; each run gets one slab on top of it. Cut-outs (sink,
 * hob), joints and fabrication are not part of this phase. A dishwasher in the line is covered like a cabinet, and so
 * are fillers, except in a corner, where the worktop of the other run is in the way.
 */

export const COUNTERTOP_DEFAULTS = { thicknessMm: 38, overhang: { front: 20, back: 0, left: 0, right: 0 } satisfies CountertopOverhang } as const;

/** Run members must touch within this gap (plus the configured spacing). */
const RUN_GAP_MM = 2;

/** Built-in dishwasher without a cabinet of its own: it stands under the worktop between base cabinets. */
export const UNDER_WORKTOP_ID = "pjatalarese-60";

type Member = { cabinet: PlacedCabinet | null; /** Second arm of this L-shaped corner. */ arm?: PlacedCabinet; box: PlanBox; a: number; b: number; width: number };

const rotationKey = (deg: number) => Math.round(normalizeDegrees(deg) * 10) / 10;

export const underWorktopObjects = (layout: LayoutDocument) => objectsOf(layout).filter((o) => o.catalogId === UNDER_WORKTOP_ID);

/** Groups base cabinets (and dishwashers between or beside them) into straight runs, left to right seen from the front. */
function worktopRuns(layout: LayoutDocument, spacingMm: number): Member[][] {
  const member = (cabinet: PlacedCabinet | null, box: PlanBox): Member => {
    const { u, v } = frame(box.rotationDeg);
    return { cabinet, box, a: dot(box.origin, u), b: dot(box.origin, v), width: box.widthMm };
  };
  const groups = new Map<string, Member[]>();
  for (const cabinet of layout.cabinets) {
    if (categoryOf(cabinet.config) !== "base" || cabinet.config.filler?.kind === "corner") continue;
    const m = member(cabinet, rowBox(cabinet));
    const key = `${rotationKey(m.box.rotationDeg)}:${Math.round(m.b)}:${m.box.topMm}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  // The second arm of an L-shaped corner belongs to the row of the other wall, in front of the worktop of the first one.
  for (const arm of layout.cabinets.filter((c) => isLCorner(c.config))) {
    const m = { ...member(null, secondArmBox(arm, rowBox(arm).depthMm + COUNTERTOP_DEFAULTS.overhang.front)), arm };
    const key = [...groups].find(([, [g]]) => rotationKey(g.box.rotationDeg) === rotationKey(m.box.rotationDeg) && Math.abs(g.b - m.b) <= 1 && g.box.topMm === m.box.topMm)?.[0] ?? `arm:${arm.id}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const dishwashers = underWorktopObjects(layout).flatMap((o) => {
    const box = objectBox(o);
    return box ? [member(null, box)] : [];
  });
  const runs: Member[][] = [];
  for (const members of groups.values()) {
    const { box, b } = members[0];
    for (const d of dishwashers) {
      const inLine = rotationKey(d.box.rotationDeg) === rotationKey(box.rotationDeg) && Math.abs(d.b - b) <= 1 && d.box.topMm <= box.topMm;
      const inCabinet = members.some((m) => Math.min(m.a + m.width, d.a + d.width) - Math.max(m.a, d.a) > RUN_GAP_MM);
      if (inLine && !inCabinet) members.push(d);
    }
    members.sort((x, y) => x.a - y.a);
    let run: Member[] = [];
    for (const m of members) {
      const last = run[run.length - 1];
      if (last && m.a - (last.a + last.width) > spacingMm + RUN_GAP_MM) {
        runs.push(run);
        run = [];
      }
      run.push(m);
    }
    runs.push(run);
  }
  return runs.filter((run) => run.some((m) => m.arm || (m.cabinet && !isFiller(m.cabinet.config))));
}

const cabinetsOf = (run: Member[]) => run.flatMap((m) => (m.cabinet ? [m.cabinet] : []));

/** Groups base cabinets into straight runs; each run is ordered left to right (seen from the front). */
export function cabinetRuns(layout: LayoutDocument, spacingMm = 0): PlacedCabinet[][] {
  return worktopRuns(layout, spacingMm).map(cabinetsOf).filter((run) => run.length > 0);
}

/** One countertop per run. Settings (thickness, overhang, material, name) of a previous top over the same cabinets are kept. */
export function generateCountertops(layout: LayoutDocument, makeId: () => string, spacingMm = 0): Countertop[] {
  const used = new Set<string>();
  return worktopRuns(layout, spacingMm).map((run, i) => {
    const cabinets = cabinetsOf(run);
    const first = (run.find((m) => m.cabinet || m.arm) ?? run[0]).box;
    const { u } = frame(first.rotationDeg);
    const start = run[0].a;
    const last = run[run.length - 1];
    const length = last.a + last.width - start;
    const depth = Math.max(...run.filter((m) => m.cabinet || m.arm).map((m) => m.box.depthMm));
    // A slab over nothing but the arm belongs to the corner cabinet.
    const ids = (cabinets.length ? cabinets : run.flatMap((m) => m.arm ?? [])).map((c) => c.id);
    const previous = layout.countertops.find((t) => !used.has(t.id) && t.cabinetIds.some((id) => ids.includes(id)));
    if (previous) used.add(previous.id);
    const origin = localToPlan({ xMm: first.origin.x, yMm: first.origin.y, rotationDeg: first.rotationDeg }, start - dot(first.origin, u), 0);
    return {
      id: previous?.id ?? makeId(),
      name: previous?.name ?? KITCHEN_WORDS.worktop(i + 1),
      placement: roundPlacement({ xMm: origin.x, yMm: origin.y, elevationMm: first.topMm, rotationDeg: first.rotationDeg }),
      lengthMm: Math.round(length),
      depthMm: Math.round(depth),
      thicknessMm: previous?.thicknessMm ?? COUNTERTOP_DEFAULTS.thicknessMm,
      overhang: previous ? { ...previous.overhang } : { ...COUNTERTOP_DEFAULTS.overhang },
      materialId: previous?.materialId ?? null,
      cabinetIds: ids,
    };
  });
}
