import { isLCorner } from "@/engines/cabinet";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { objectBox, objectsOf } from "@/features/furniture/layout/objects";
import { cabinetOutline, categoryOf, secondArmBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet, PlanBox } from "@/features/furniture/layout/types";
import { getCatalogObject } from "@/features/furniture/objects/catalog";

import { BASE_HEIGHT_MM } from "./cabinets";
import { alongOf, inwardOf, sameDirection, type RunFrame } from "./run-frame";
import { gapsOf, panelsOn, TOUCH_MM, type KitchenRun, type Unit } from "./units";
import { worktopTop } from "./upper-row";

/** One wall seen from the front: `s` from left to right, heights from the floor, both in millimetres. */

export type Shown = Omit<Unit, "kind"> & { kind: Unit["kind"] | "filler" };
export type WallUnit = { run: KitchenRun; unit: Shown; cabinet: PlacedCabinet | undefined; /** A dishwasher is as high as the base cabinets of its row. */ heightMm: number };
export type WallOpening = { id: string; type: string; s: number; widthMm: number; heightMm: number; sillHeightMm: number };
export type WallHood = { id: string; s: number; box: PlanBox };
export type FreeObject = { id: string; name: string; box: PlanBox; onCeiling: boolean };
export type WallThing = FreeObject & { s: number };
export type WallView = { lengthMm: number; ceilingMm: number; units: WallUnit[]; openings: WallOpening[]; hoods: WallHood[]; /** A free fridge, a TV: what stands or hangs at this wall on its own. */ things: WallThing[] };

/** Objects that belong to no cabinet: free fridges and other machines, furniture and decor. */
export const freeObjects = (layout: LayoutDocument): FreeObject[] =>
  objectsOf(layout).flatMap((o) => {
    const entry = getCatalogObject(o.catalogId);
    const box = objectBox(o);
    const free = entry && (entry.category !== "appliance" || entry.mounting === "floor" || entry.mounting === "ceiling");
    return free && box ? [{ id: o.id, name: entry.name, box, onCeiling: entry.mounting === "ceiling" }] : [];
  });

/** How far from the wall something still belongs to its picture. */
const AT_WALL_MM = 100;

export function wallView(ctx: RoomContext, layout: LayoutDocument, runs: readonly KitchenRun[], frame: RunFrame): WallView {
  const room = ctx.doc;
  const length = frame.lengthMm;
  const wall = room.walls.find((w) => w.id === frame.wallId);
  const forward = wall ? frame.origin.x === wall.start.x && frame.origin.y === wall.start.y : true;
  const openings = room.openings.filter((o) => o.wallId === frame.wallId).map((o) => ({ ...o, s: forward ? o.offsetMm : length - o.offsetMm - o.widthMm }));
  const hoods = objectsOf(layout).flatMap((o) => {
    const box = o.catalogId.startsWith("aspirator") && getCatalogObject(o.catalogId)?.mounting === "wall" ? objectBox(o) : null;
    if (!box || !sameDirection(box.rotationDeg, frame.rotationDeg)) return [];
    const s = alongOf(frame, box.origin);
    return s > -1 && s < length ? [{ id: o.id, s, box }] : [];
  });
  const things = (wall ? freeObjects(layout) : []).flatMap((o) => {
    if (o.onCeiling || !sameDirection(o.box.rotationDeg, frame.rotationDeg) || Math.abs(inwardOf(frame, o.box.origin)) > AT_WALL_MM) return [];
    const s = alongOf(frame, o.box.origin);
    return s > -1 && s < length ? [{ ...o, s }] : [];
  });
  const bases = layout.cabinets.filter((c) => categoryOf(c.config) === "base");
  const units = runs.flatMap((run) => {
    const rowHeight = (bases.find((c) => run.units.some((u) => u.id === c.id)) ?? bases[0])?.config.height ?? BASE_HEIGHT_MM;
    const panels = panelsOn(layout, run);
    return run.units.map((unit): WallUnit => {
      // A dishwasher looks like its front.
      const cabinet = unit.kind === "dishwasher" ? panels.find((p) => p.panel.config.filler?.kind === "dishwasher" && Math.abs(p.s - unit.s) <= TOUCH_MM)?.panel : layout.cabinets.find((c) => c.id === unit.id);
      return { run, unit, cabinet, heightMm: cabinet?.config.height ?? rowHeight };
    });
  });
  const fillers = runs.flatMap((run) => {
    const board = (c: PlacedCabinet, s: number): WallUnit => ({ run, unit: { id: c.id, kind: "filler", s, widthMm: c.config.width }, cabinet: c, heightMm: c.config.height });
    return [
      ...gapsOf(ctx, layout, run).flatMap(({ filler, from }) => (filler ? [board(filler, from)] : [])),
      ...panelsOn(layout, run).flatMap(({ panel, s }) => (panel.config.filler?.kind === "end" ? [board(panel, s)] : [])),
    ];
  });
  // The second arm of an L-shaped corner: its leaf is seen here, but the cabinet is moved and sized on its own wall.
  const arms = (frame.wallId === null ? [] : bases.filter((c) => isLCorner(c.config))).flatMap((c): WallUnit[] => {
    const box = secondArmBox(c, c.config.depth + c.config.frontThickness);
    if (!sameDirection(box.rotationDeg, frame.rotationDeg) || Math.abs(inwardOf(frame, box.origin)) > AT_WALL_MM) return [];
    const run = runs.find((r) => r.level === "base") ?? { key: `${frame.wallId}:base`, level: "base", frame, units: [] };
    return [{ run, unit: { id: c.id, kind: "filler", s: Math.round(alongOf(frame, box.origin)), widthMm: box.widthMm }, cabinet: c, heightMm: c.config.height }];
  });
  return { lengthMm: length, ceilingMm: room.ceilingHeightMm, units: [...units, ...fillers, ...arms], openings, hoods, things };
}

export type Rect = { left: number; right: number; bottom: number; top: number };

export function unitRect({ unit, cabinet, heightMm }: WallUnit): Rect {
  const bottom = cabinet?.placement.elevationMm ?? 0;
  return { left: unit.s, right: unit.s + unit.widthMm, bottom, top: bottom + heightMm };
}

/** Cabinets a selection box touches; fillers follow their neighbours and are not picked up. */
export const unitsIn = (view: WallView, a: MeasurePoint, b: MeasurePoint): string[] =>
  view.units
    .filter((u) => u.unit.kind !== "filler")
    .filter((u) => {
      const r = unitRect(u);
      return r.left < Math.max(a.x, b.x) && r.right > Math.min(a.x, b.x) && r.bottom < Math.max(a.y, b.y) && r.top > Math.min(a.y, b.y);
    })
    .map((u) => u.unit.id);

export type MeasurePoint = { x: number; y: number };
/** Upright and level edges a measured point jumps to. */
export type SnapLines = { xs: number[]; ys: number[] };

export function wallSnapLines(layout: LayoutDocument, view: WallView): SnapLines {
  const rects = [
    ...view.units.map(unitRect),
    ...view.openings.map((o): Rect => ({ left: o.s, right: o.s + o.widthMm, bottom: o.sillHeightMm, top: o.sillHeightMm + o.heightMm })),
    ...view.hoods.map(({ s, box }): Rect => ({ left: s, right: s + box.widthMm, bottom: box.bottomMm, top: box.topMm })),
  ];
  const worktop = view.units.some((u) => u.run.level === "base") ? [worktopTop(layout)] : [];
  return { xs: [0, view.lengthMm, ...rects.flatMap((r) => [r.left, r.right])], ys: [0, view.ceilingMm, ...worktop, ...rects.flatMap((r) => [r.bottom, r.top])] };
}

/** The same for the plan: corners of the walls and cabinets, and the ends of doors and windows. */
export function planSnapLines(ctx: RoomContext, layout: LayoutDocument): SnapLines {
  const openings = ctx.doc.openings.flatMap((o) => {
    const wall = ctx.doc.walls.find((w) => w.id === o.wallId);
    if (!wall) return [];
    const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    return [o.offsetMm, o.offsetMm + o.widthMm].map((s) => ({ x: wall.start.x + ((wall.end.x - wall.start.x) * s) / length, y: wall.start.y + ((wall.end.y - wall.start.y) * s) / length }));
  });
  const points = [...ctx.doc.walls.map((w) => w.start), ...openings, ...layout.cabinets.flatMap((c) => cabinetOutline(c))];
  return { xs: points.map((p) => p.x), ys: points.map((p) => p.y) };
}

const nearest = (value: number, lines: readonly number[], tolerance: number) =>
  lines.reduce<number | null>((best, line) => (Math.abs(line - value) <= tolerance && (best === null || Math.abs(line - value) < Math.abs(best - value)) ? line : best), null);

export type Snapped = MeasurePoint & { onX: boolean; onY: boolean };

export function snapPoint(p: MeasurePoint, lines: SnapLines, toleranceMm: number): Snapped {
  const x = nearest(p.x, lines.xs, toleranceMm);
  const y = nearest(p.y, lines.ys, toleranceMm);
  return { x: x ?? p.x, y: y ?? p.y, onX: x !== null, onY: y !== null };
}

export const distanceMm = (a: MeasurePoint, b: MeasurePoint) => Math.round(Math.hypot(b.x - a.x, b.y - a.y));
