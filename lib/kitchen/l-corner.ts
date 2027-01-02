import { isLCorner } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { categoryOf, localToPlan } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { distance } from "@/features/rooms/calculations/geometry";

import { arrange } from "./arrange";
import { pointAt, sameDirection, wallRunFrame, type RunFrame } from "./run-frame";
import { isCornerUnit, kitchenRuns, reachAt, TOUCH_MM, unitEnd, type KitchenRun, type Unit } from "./units";
import { writeRun } from "./edit";

/** An L-shaped corner takes its width on two walls: both rows make room, and a corner cabinet that stands there is replaced. */

/** The wall its second arm stands on; null when the walls do not meet there at a right angle. */
function secondWall(ctx: RoomContext, own: RunFrame, side: "left" | "right"): RunFrame | null {
  const corner = pointAt(own, side === "left" ? 0 : own.lengthMm);
  const turned = own.rotationDeg + (side === "left" ? 270 : 90);
  return ctx.frames.map(wallRunFrame).find((f) => sameDirection(f.rotationDeg, turned) && distance(pointAt(f, side === "left" ? f.lengthMm : 0), corner) <= TOUCH_MM) ?? null;
}

/** The corner cabinet at this end of a row. */
function cornerAt(run: KitchenRun | undefined, atEnd: boolean): Unit | null {
  const unit = run?.units[atEnd ? run.units.length - 1 : 0];
  return run && unit && isCornerUnit(unit) && (atEnd ? run.frame.lengthMm - unitEnd(unit) : unit.s) <= TOUCH_MM ? unit : null;
}

/** The units of a row beside a cabinet of `widthMm` at its end; null when they do not fit. */
function besideCorner(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun, atEnd: boolean, { config }: PlacedCabinet): Unit[] | null {
  const length = run.frame.lengthMm;
  const old = cornerAt(run, atEnd);
  // Counted from the corner, whichever end of the row it is.
  const fromCorner = (units: readonly Unit[]) => (atEnd ? units.map((u) => ({ ...u, s: length - unitEnd(u) })).reverse() : [...units]);
  const rest = fromCorner(run.units.filter((u) => u !== old));
  const reach = reachAt(ctx, layout, { ...run, units: rest, span: { bottomMm: 0, topMm: config.height } }, atEnd ? length - 1 : 1);
  if (!reach) return null;
  // The corner itself never gives way, also when the far end of the row is held by the next wall.
  const room = atEnd ? { from: length - reach.to, to: length - reach.from, joinStart: true, joinEnd: reach.joinStart } : { ...reach, joinStart: true };
  if (room.from > 1 || room.to < config.width - 1) return null;
  // A plain unit: the row closes up behind a narrower one, which it does not do behind a corner cabinet.
  const unit: Unit = { id: "", kind: "open", s: 0, widthMm: config.width };
  const units = arrange([unit, ...rest], 0, old ? old.widthMm : Math.min(config.width, rest[0]?.s ?? config.width), room);
  return units && units[0].s <= 1 ? fromCorner(units.slice(1)) : null;
}

/** The layout with this L-shaped corner in place, before worktop and appliances follow. */
export function withLCorner(ctx: RoomContext, layout: LayoutDocument, run: KitchenRun, cabinet: PlacedCabinet): LayoutDocument | null {
  const side = cabinet.config.blindCorner?.side ?? "left";
  const wall = secondWall(ctx, run.frame, side);
  if (!wall) return null;
  const other = kitchenRuns(ctx, layout).find((r) => r.key === `${wall.wallId}:base`);
  const rows = [{ run, atEnd: side === "right" }, ...(other ? [{ run: other, atEnd: side === "left" }] : [])];
  const old = new Set(rows.flatMap((r) => cornerAt(r.run, r.atEnd)?.id ?? []));
  const cleared = { ...layout, cabinets: layout.cabinets.filter((c) => !old.has(c.id)) };
  let next: LayoutDocument = cleared;
  for (const row of rows) {
    // The other row makes room too, so it does not count here.
    const turned = new Set(rows.filter((r) => r !== row).flatMap((r) => r.run.units.map((u) => u.id)));
    const units = besideCorner(ctx, { ...cleared, cabinets: cleared.cabinets.filter((c) => !turned.has(c.id)) }, row.run, row.atEnd, cabinet);
    if (!units) return null;
    next = writeRun(next, row.run, units);
  }
  return { ...next, cabinets: [...next.cabinets, cabinet] };
}

/** Corners for a new one: where a blind corner cabinet stands first, then the others; never where there is one already. */
export function lCornerPlaces(layout: LayoutDocument, walls: readonly { key: string; frame: RunFrame }[]): { key: string; s: number }[] {
  const taken = layout.cabinets.flatMap((c) => {
    if (!c.config.blindCorner || categoryOf(c.config) === "wall") return [];
    return [{ l: isLCorner(c.config), at: localToPlan(c.placement, c.config.blindCorner.side === "right" ? c.config.width : 0, 0) }];
  });
  const places = walls.flatMap(({ key, frame }) =>
    [0, frame.lengthMm].map((s) => ({ key, s, there: taken.find((t) => distance(t.at, pointAt(frame, s)) <= TOUCH_MM) })),
  );
  return [...places.filter((p) => p.there && !p.there.l), ...places.filter((p) => !p.there)];
}
