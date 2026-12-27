import { add, scale } from "../calculations/geometry";
import { formatMm } from "../format";
import type { Point } from "../types";
import type { RoomModel } from "./room-model";
import { mmToWorld, planToWorld, type Vec3 } from "./units";
import { outwardOf } from "./wall-geometry";

/** A measurement in the 3D view: an optional line and a label, all in world units. */
export type Dimension3D = { key: string; kind: "room" | "wall" | "height" | "opening" | "obstacle"; label: string; position: Vec3; line?: [Vec3, Vec3] };

const DIMENSION_GAP_MM = 300;
const n = (mm: number) => Math.round(mm).toLocaleString("en-US").replace(/,/g, " ");

/**
 * Measurements derived from the room model: overall width/length, every wall (length and thickness),
 * wall heights, openings, and the selected obstacle. Values are the stored millimeters.
 */
export function roomDimensions(model: RoomModel, selectedObstacleId?: string | null): Dimension3D[] {
  const dims: Dimension3D[] = [];
  const { innerBounds: ib, outerBounds: ob } = model;

  const widthZ = ob.minY - DIMENSION_GAP_MM;
  dims.push({
    key: "room-width",
    kind: "room",
    label: `Gjerësia ${formatMm(ib.maxX - ib.minX)}`,
    position: planToWorld({ x: (ib.minX + ib.maxX) / 2, y: widthZ }),
    line: [planToWorld({ x: ib.minX, y: widthZ }), planToWorld({ x: ib.maxX, y: widthZ })],
  });
  const lengthX = ob.maxX + DIMENSION_GAP_MM;
  dims.push({
    key: "room-length",
    kind: "room",
    label: `Gjatësia ${formatMm(ib.maxY - ib.minY)}`,
    position: planToWorld({ x: lengthX, y: (ib.minY + ib.maxY) / 2 }),
    line: [planToWorld({ x: lengthX, y: ib.minY }), planToWorld({ x: lengthX, y: ib.maxY })],
  });

  for (const wall of model.walls) {
    const mid: Point = scale(add(wall.start, wall.end), 0.5);
    const outside = add(mid, scale(outwardOf(wall), wall.thicknessMm + 150));
    dims.push({
      key: `wall-${wall.id}`,
      kind: "wall",
      label: `${wall.label}: ${n(wall.lengthMm)} mm · tr. ${n(wall.thicknessMm)}`,
      position: planToWorld(outside, wall.heightMm),
    });
    if (wall.index === 0 || wall.heightMm !== model.ceilingHeightMm) {
      const at = wall.index === 0 ? wall.start : mid;
      dims.push({
        key: `height-${wall.id}`,
        kind: "height",
        label: `Lartësia ${formatMm(wall.heightMm)}`,
        position: planToWorld(at, wall.heightMm / 2),
        line: [planToWorld(at, 0), planToWorld(at, wall.heightMm)],
      });
    }
  }

  for (const o of model.openings) {
    const sill = o.type === "window" ? ` · parapeti ${n(o.sillHeightMm)}` : "";
    const [x, y, z] = o.center;
    dims.push({
      key: `opening-${o.id}`,
      kind: "opening",
      label: `${n(o.widthMm)} × ${n(o.heightMm)}${sill}`,
      position: [x, y + mmToWorld(o.heightMm / 2 + 80), z],
    });
  }

  const selected = model.obstacles.find((o) => o.id === selectedObstacleId);
  if (selected) {
    dims.push({
      key: `obstacle-${selected.id}`,
      kind: "obstacle",
      label: `${n(selected.footprint.widthMm)} × ${n(selected.footprint.depthMm)} × ${n(selected.heightMm)} mm`,
      position: planToWorld(selected.footprint.center, selected.zMm + selected.heightMm + 80),
    });
  }
  return dims;
}
