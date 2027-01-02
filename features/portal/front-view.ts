import { isFloatingShelf } from "@/engines/cabinet";
import { floatingShelfThickness, shelfLevels } from "@/engines/cabinet/floating-shelf";
import { baseHeight } from "@/engines/cabinet/layout";
import { roomContext } from "@/features/furniture/layout/collision";
import { countertopBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import type { RoomDocument } from "@/features/rooms/types";
import { kindOf } from "@/lib/kitchen/cabinets";
import { alongOf, inwardOf, sameDirection } from "@/lib/kitchen/run-frame";
import { gapsOf, kitchenRuns, panelsOn, type KitchenRun } from "@/lib/kitchen/units";

/*
 * The kitchen from the front, as the client's pages draw it (pure): the wall with the most cabinets, in millimetres,
 * x along the wall and y down from the floor (0), so heights are negative.
 */

type Box = { x: number; y: number; width: number; height: number };
export type FrontUnit = Box & { id: string; kind: ReturnType<typeof kindOf>; plinth: number; drawers: number; doors: number };
export type KitchenFront = { view: Box; floor: number; units: FrontUnit[]; worktops: Box[]; openings: (Box & { id: string; window: boolean })[] };

const VIEW_RATIO = 340 / 200;
const SIDE_MM = 180;
const LOWEST_TOP_MM = 2250;
/** Share of the picture below the floor line. */
const FLOOR_SHARE = 0.14;
/** A worktop this close to the wall's back line belongs to it. */
const WORKTOP_DEPTH_MM = 400;

const widthOf = (runs: readonly KitchenRun[]) => runs.flatMap((r) => r.units).reduce((sum, u) => sum + u.widthMm, 0);

function frontUnit(cabinet: PlacedCabinet, s: number): FrontUnit {
  const { config, placement } = cabinet;
  const kind = kindOf(config);
  const section = config.sections[0];
  return {
    id: cabinet.id,
    kind,
    x: s,
    y: -(placement.elevationMm + config.height),
    width: config.width,
    height: config.height,
    plinth: config.filler?.kind === "end" ? 0 : baseHeight(config),
    drawers: kind === "drawer" || kind === "cooktop" ? (section?.drawerCount ?? 3) : 0,
    doors: section?.front === "doors" && !config.filler ? section.doorCount : 0,
  };
}

/** null when no cabinet stands along a line. */
export function kitchenFront(doc: RoomDocument, layout: LayoutDocument): KitchenFront | null {
  const ctx = roomContext(doc);
  const all = kitchenRuns(ctx, layout);
  const sides = all.map((run) => (run.frame.wallId === null ? [run] : all.filter((r) => r.frame.wallId === run.frame.wallId)));
  const runs = sides.reduce<KitchenRun[]>((best, side) => (widthOf(side) > widthOf(best) ? side : best), []);
  if (runs.length === 0) return null;
  const { frame } = runs[0];

  const units = runs.flatMap((run) => [
    ...run.units.flatMap((u) => {
      const cabinet = layout.cabinets.find((c) => c.id === u.id);
      if (!cabinet) return [];
      const unit = frontUnit(cabinet, u.s);
      if (!isFloatingShelf(cabinet.config)) return [unit];
      const thick = floatingShelfThickness(cabinet.config);
      return shelfLevels(cabinet.config).map((level) => ({ ...unit, id: `${unit.id}:${level}`, y: -(cabinet.placement.elevationMm + level + thick), height: thick }));
    }),
    ...gapsOf(ctx, layout, run).flatMap(({ filler, from }) => (filler ? [frontUnit(filler, from)] : [])),
    ...panelsOn(layout, run).map(({ panel, s }) => frontUnit(panel, s)),
  ]);
  if (units.length === 0) return null;

  const worktops = layout.countertops.flatMap((c): Box[] => {
    const box = countertopBox(c);
    if (!sameDirection(box.rotationDeg, frame.rotationDeg) || Math.abs(inwardOf(frame, box.origin)) > WORKTOP_DEPTH_MM) return [];
    return [{ x: alongOf(frame, box.origin), y: -box.topMm, width: box.widthMm, height: box.topMm - box.bottomMm }];
  });

  const wall = doc.walls.find((w) => w.id === frame.wallId);
  const forward = !wall || (frame.origin.x === wall.start.x && frame.origin.y === wall.start.y);
  const openings = (wall ? doc.openings.filter((o) => o.wallId === wall.id) : []).map((o) => ({
    id: o.id,
    window: o.type === "window",
    x: forward ? o.offsetMm : frame.lengthMm - o.offsetMm - o.widthMm,
    y: -(o.sillHeightMm + o.heightMm),
    width: o.widthMm,
    height: o.heightMm,
  }));

  const things = [...units, ...worktops];
  const from = Math.min(...things.map((b) => b.x)) - SIDE_MM;
  const to = Math.max(...things.map((b) => b.x + b.width)) + SIDE_MM;
  const top = Math.max(LOWEST_TOP_MM, ...units.map((b) => SIDE_MM - b.y));
  const height = Math.max(top / (1 - FLOOR_SHARE), (to - from) / VIEW_RATIO);
  const width = height * VIEW_RATIO;
  const floor = height * FLOOR_SHARE;
  return { view: { x: (from + to - width) / 2, y: floor - height, width, height }, floor, units, worktops, openings };
}
