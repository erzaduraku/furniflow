import { dot, normalizeDegrees } from "@/features/rooms/calculations/geometry";

import { cabinetBox, categoryOf, frame, localToPlan, roundPlacement } from "./placement";
import type { Countertop, CountertopOverhang, LayoutDocument, PlacedCabinet } from "./types";

/*
 * Countertops are generated from the base cabinet arrangement: base cabinets with the same orientation, back line and
 * top height that touch (within the cabinet spacing) form a run; each run gets one slab on top of it. Cut-outs (sink,
 * hob), joints and fabrication are not part of this phase.
 */

export const COUNTERTOP_DEFAULTS = { thicknessMm: 38, overhang: { front: 20, back: 0, left: 0, right: 0 } satisfies CountertopOverhang } as const;

/** Run members must touch within this gap (plus the configured spacing). */
const RUN_GAP_MM = 2;

type Member = { cabinet: PlacedCabinet; a: number; b: number; width: number; depth: number; top: number };

/** Groups base cabinets into straight runs; each run is ordered left to right (seen from the front). */
export function cabinetRuns(layout: LayoutDocument, spacingMm = 0): PlacedCabinet[][] {
  const groups = new Map<string, Member[]>();
  for (const cabinet of layout.cabinets) {
    if (categoryOf(cabinet.config) !== "base") continue;
    const box = cabinetBox(cabinet);
    const rot = Math.round(normalizeDegrees(box.rotationDeg) * 10) / 10;
    const { u, v } = frame(box.rotationDeg);
    const b = dot(box.origin, v);
    const key = `${rot}:${Math.round(b)}:${box.topMm}`;
    const list = groups.get(key) ?? [];
    list.push({ cabinet, a: dot(box.origin, u), b, width: box.widthMm, depth: box.depthMm, top: box.topMm });
    groups.set(key, list);
  }
  const runs: PlacedCabinet[][] = [];
  for (const members of groups.values()) {
    members.sort((x, y) => x.a - y.a);
    let run: Member[] = [];
    for (const m of members) {
      const last = run[run.length - 1];
      if (last && m.a - (last.a + last.width) > spacingMm + RUN_GAP_MM) {
        runs.push(run.map((r) => r.cabinet));
        run = [];
      }
      run.push(m);
    }
    if (run.length) runs.push(run.map((r) => r.cabinet));
  }
  return runs;
}

/** One countertop per run. Settings (thickness, overhang, material, name) of a previous top over the same cabinets are kept. */
export function generateCountertops(layout: LayoutDocument, makeId: () => string, spacingMm = 0): Countertop[] {
  const used = new Set<string>();
  return cabinetRuns(layout, spacingMm).map((run, i) => {
    const first = cabinetBox(run[0]);
    const last = cabinetBox(run[run.length - 1]);
    const { u } = frame(first.rotationDeg);
    const length = dot(last.origin, u) + last.widthMm - dot(first.origin, u);
    const depth = Math.max(...run.map((c) => cabinetBox(c).depthMm));
    const ids = run.map((c) => c.id);
    const previous = layout.countertops.find((t) => !used.has(t.id) && t.cabinetIds.some((id) => ids.includes(id)));
    if (previous) used.add(previous.id);
    const origin = localToPlan(run[0].placement, 0, 0);
    return {
      id: previous?.id ?? makeId(),
      name: previous?.name ?? `Countertop ${i + 1}`,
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
