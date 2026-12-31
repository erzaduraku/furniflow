import { isFiller } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { cabinetBox, categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { mod } from "@/lib/templates/modules";
import { WIDTH_STEP_MM } from "@/lib/templates/types";

import { CORNER_OFFSET_MM, moduleName, placedCabinet, UPPER_CORNER_OFFSET_MM, UPPER_DEPTH_MM, UPPER_ELEVATION_MM, UPPER_HEIGHT_MM, upperConfig } from "./cabinets";
import { DEFAULT_FILLER_RULES } from "./filler-rules";
import type { MakeId } from "./fittings";
import { blockedIntervals, boxInterval, freeSegments, placementAt, sameDirection, inwardOf, type Interval, type RunFrame } from "./run-frame";
import { chooseWidths } from "./widths";

const MIN_UPPER_MM = 300;
/** A base row that ends this close to a corner or its wall belongs to it: the upper row goes all the way. */
const NEAR_MM = DEFAULT_FILLER_RULES.maxMm;
const FULL_UPPER = { ...mod("door", 600), minMm: MIN_UPPER_MM, maxMm: 900 };

export type UpperOptions = {
  /** Side on which the neighbouring wall also has upper cabinets and this wall takes the corner. */
  cornerAt?: "start" | "end" | "both" | null;
  /** Length left free at an end because the other wall's corner cabinet covers it. */
  insetStartMm?: number;
  insetEndMm?: number;
  /** Covered part of a corner cabinet. */
  cornerOffsetMm?: number;
  /** Lower edge above the floor, when the row was moved up or down. */
  elevationMm?: number;
  ignoreOpenings?: boolean;
};

/** Cabinets standing (or hanging) with their back on this run; fillers are not units of a run. */
export function cabinetsOn(layout: LayoutDocument, f: RunFrame): PlacedCabinet[] {
  return layout.cabinets.filter((c) => !isFiller(c.config) && sameDirection(c.placement.rotationDeg, f.rotationDeg) && Math.abs(inwardOf(f, { x: c.placement.xMm, y: c.placement.yMm })) < 60);
}

export const upperHeight = (ceilingMm: number, elevationMm = UPPER_ELEVATION_MM) => Math.min(UPPER_HEIGHT_MM, Math.floor((ceilingMm - elevationMm - 10) / 10) * 10);

/** Wall cabinets above the base cabinets of a run, around windows, tall units and the hood. */
export function planUppers(ctx: RoomContext, layout: LayoutDocument, f: RunFrame, makeId: MakeId, options: UpperOptions = {}): PlacedCabinet[] {
  const elevation = options.elevationMm ?? UPPER_ELEVATION_MM;
  const height = upperHeight(ctx.doc.ceilingHeightMm, elevation);
  if (height < MIN_UPPER_MM) return [];
  const top = elevation + height;
  const base = cabinetsOn(layout, f).filter((c) => categoryOf(c.config) === "base");
  if (base.length === 0) return [];
  const spans = base.flatMap((c) => boxInterval(f, cabinetBox(c), UPPER_DEPTH_MM, 0, top) ?? []);
  const { insetStartMm = 0, insetEndMm = 0, cornerOffsetMm = UPPER_CORNER_OFFSET_MM } = options;
  const cornerStart = options.cornerAt === "start" || options.cornerAt === "both";
  const cornerEnd = options.cornerAt === "end" || options.cornerAt === "both";
  // The base row stops further from the corner than the upper row has to: it is deeper.
  const joined = (inset: number, corner: boolean, distance: number) => (corner ? distance <= NEAR_MM : inset > 0 && distance <= CORNER_OFFSET_MM + NEAR_MM);
  const [first, last] = [Math.min(...spans), Math.max(...spans)];
  const from = joined(insetStartMm, cornerStart, first) ? insetStartMm : Math.max(insetStartMm, first);
  const to = f.lengthMm - (joined(insetEndMm, cornerEnd, f.lengthMm - last) ? insetEndMm : Math.max(insetEndMm, f.lengthMm - last));

  const blocked: Interval[] = options.ignoreOpenings ? [] : blockedIntervals(ctx, f, UPPER_DEPTH_MM, elevation, top);
  const cabinets = layout.cabinets.map((c) => boxInterval(f, cabinetBox(c), UPPER_DEPTH_MM, elevation, top));
  const objects = objectsOf(layout).map((o) => {
    const box = objectBox(o);
    return box ? boxInterval(f, box, UPPER_DEPTH_MM, elevation, top) : null;
  });
  for (const i of [...cabinets, ...objects]) if (i) blocked.push(i);

  return freeSegments(from, to, blocked).flatMap(([a, b]) => {
    const atStart = cornerStart && a <= 1;
    const atEnd = cornerEnd && b >= f.lengthMm - 1;
    const toEnd = insetEndMm > 0 && b >= f.lengthMm - insetEndMm - 1;
    return fillSegment(a, b, atStart, atEnd, toEnd, cornerOffsetMm).map(({ s, width, corner }) => {
      const config = upperConfig(makeId(), width, height, corner, cornerOffsetMm);
      return placedCabinet(config, moduleName("upper", width), placementAt(f, s, elevation));
    });
  });
}

function fillSegment(a: number, b: number, cornerStart: boolean, cornerEnd: boolean, toEnd: boolean, cornerOffsetMm: number): { s: number; width: number; corner: "left" | "right" | null }[] {
  const corners = (cornerStart ? 1 : 0) + (cornerEnd ? 1 : 0);
  const free = b - a;
  const cornerMin = Math.ceil((cornerOffsetMm + MIN_UPPER_MM) / WIDTH_STEP_MM) * WIDTH_STEP_MM;
  if (free < Math.max(MIN_UPPER_MM, corners * cornerMin)) return [];
  let best: { widths: number[]; leftoverMm: number; cost: number } | null = null;
  const guess = Math.max(corners, Math.round(free / 600));
  for (const count of [guess, guess - 1, guess + 1]) {
    if (count < Math.max(1, corners)) continue;
    const modules = Array.from({ length: count }, (_, i) =>
      (cornerStart && i === 0) || (cornerEnd && i === count - 1) ? { ...mod("door", cornerMin), minMm: cornerMin, maxMm: 900 } : FULL_UPPER,
    );
    const choice = chooseWidths(modules, free);
    if (choice && (!best || choice.cost < best.cost)) best = choice;
  }
  if (!best) return [];
  // The row closes up against the corner; what is left over goes to the other end.
  let s = cornerStart || !(cornerEnd || toEnd) ? a : a + best.leftoverMm;
  return best.widths.map((width, i) => {
    const corner: "left" | "right" | null = cornerStart && i === 0 ? "left" : cornerEnd && i === best.widths.length - 1 ? "right" : null;
    const item = { s, width, corner };
    s += width;
    return item;
  });
}
