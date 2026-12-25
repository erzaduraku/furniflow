import type { RoomContext } from "@/features/furniture/layout/collision";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { cabinetBox, categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { mod } from "@/lib/templates/modules";

import { moduleName, placedCabinet, UPPER_CORNER_OFFSET_MM, UPPER_DEPTH_MM, UPPER_ELEVATION_MM, UPPER_HEIGHT_MM, upperConfig } from "./cabinets";
import type { MakeId } from "./fittings";
import { blockedIntervals, boxInterval, freeSegments, placementAt, sameDirection, inwardOf, type Interval, type RunFrame } from "./run-frame";
import { chooseWidths } from "./widths";

const MIN_UPPER_MM = 300;
const CORNER_UPPER = mod("door", 650);
const FULL_UPPER = { ...mod("door", 600), minMm: MIN_UPPER_MM, maxMm: 900 };

export type UpperOptions = {
  /** Side on which the neighbouring wall also has upper cabinets and this wall takes the corner. */
  cornerAt?: "start" | "end" | "both" | null;
  /** Length left free at an end because the other wall's corner cabinet covers it. */
  insetStartMm?: number;
  insetEndMm?: number;
  ignoreOpenings?: boolean;
};

/** Cabinets standing (or hanging) with their back on this run. */
export function cabinetsOn(layout: LayoutDocument, f: RunFrame): PlacedCabinet[] {
  return layout.cabinets.filter((c) => sameDirection(c.placement.rotationDeg, f.rotationDeg) && Math.abs(inwardOf(f, { x: c.placement.xMm, y: c.placement.yMm })) < 60);
}

export const upperHeight = (ceilingMm: number) => Math.min(UPPER_HEIGHT_MM, Math.floor((ceilingMm - UPPER_ELEVATION_MM - 10) / 10) * 10);

/** Wall cabinets above the base cabinets of a run, around windows, tall units and the hood. */
export function planUppers(ctx: RoomContext, layout: LayoutDocument, f: RunFrame, makeId: MakeId, options: UpperOptions = {}): PlacedCabinet[] {
  const height = upperHeight(ctx.doc.ceilingHeightMm);
  if (height < MIN_UPPER_MM) return [];
  const top = UPPER_ELEVATION_MM + height;
  const base = cabinetsOn(layout, f).filter((c) => categoryOf(c.config) === "base");
  if (base.length === 0) return [];
  const spans = base.flatMap((c) => boxInterval(f, cabinetBox(c), UPPER_DEPTH_MM, 0, top) ?? []);
  const from = Math.max(options.insetStartMm ?? 0, Math.min(...spans));
  const to = Math.min(f.lengthMm - (options.insetEndMm ?? 0), Math.max(...spans));

  const blocked: Interval[] = options.ignoreOpenings ? [] : blockedIntervals(ctx, f, UPPER_DEPTH_MM, UPPER_ELEVATION_MM, top);
  const cabinets = layout.cabinets.map((c) => boxInterval(f, cabinetBox(c), UPPER_DEPTH_MM, UPPER_ELEVATION_MM, top));
  const objects = objectsOf(layout).map((o) => {
    const box = objectBox(o);
    return box ? boxInterval(f, box, UPPER_DEPTH_MM, UPPER_ELEVATION_MM, top) : null;
  });
  for (const i of [...cabinets, ...objects]) if (i) blocked.push(i);

  const cornerStart = options.cornerAt === "start" || options.cornerAt === "both";
  const cornerEnd = options.cornerAt === "end" || options.cornerAt === "both";
  return freeSegments(from, to, blocked).flatMap(([a, b]) => {
    const atStart = cornerStart && a <= 1;
    const atEnd = cornerEnd && b >= f.lengthMm - 1;
    return fillSegment(a, b, atStart, atEnd).map(({ s, width, corner }) => {
      const config = upperConfig(makeId(), width, height, corner);
      return placedCabinet(config, moduleName("upper", width), placementAt(f, s, UPPER_ELEVATION_MM));
    });
  });
}

function fillSegment(a: number, b: number, cornerStart: boolean, cornerEnd: boolean): { s: number; width: number; corner: "left" | "right" | null }[] {
  const corners = (cornerStart ? 1 : 0) + (cornerEnd ? 1 : 0);
  const free = b - a;
  const cornerMin = UPPER_CORNER_OFFSET_MM + MIN_UPPER_MM;
  if (free < Math.max(MIN_UPPER_MM, corners * cornerMin)) return [];
  let best: { widths: number[]; leftoverMm: number; cost: number } | null = null;
  const guess = Math.max(corners, Math.round(free / 600));
  for (const count of [guess, guess - 1, guess + 1]) {
    if (count < Math.max(1, corners)) continue;
    const modules = Array.from({ length: count }, (_, i) =>
      (cornerStart && i === 0) || (cornerEnd && i === count - 1) ? { ...CORNER_UPPER, minMm: cornerMin, maxMm: 900 } : FULL_UPPER,
    );
    const choice = chooseWidths(modules, free);
    if (choice && (!best || choice.cost < best.cost)) best = choice;
  }
  if (!best) return [];
  // Without a corner on the left the cabinets close up against whatever stands on the right (hood, tall unit, wall).
  let s = cornerStart || !cornerEnd ? a : a + best.leftoverMm;
  return best.widths.map((width, i) => {
    const corner: "left" | "right" | null = cornerStart && i === 0 ? "left" : cornerEnd && i === best.widths.length - 1 ? "right" : null;
    const item = { s, width, corner };
    s += width;
    return item;
  });
}
