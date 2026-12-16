import { inwardNormal, scale, sub, wallAngleDeg, wallDirection, wallLength, wallOutline, dot } from "../calculations/geometry";
import type { Opening, Point, Wall } from "../types";
import { emptyMesh, pushPrism, clipConvex, subtractRanges, type MeshData } from "./mesh";
import { planRotationToWorldY } from "./units";

/*
 * Wall geometry: the mitred plan outline of each wall (shared with the 2D canvas, `wallOutline`) is cut by
 * planes perpendicular to the wall at every opening edge. Each slice becomes vertical prisms: full height
 * between openings, and the parts below (sill) and above (lintel) inside an opening. Openings are therefore
 * real holes, built without CSG. Faces between touching slices are left out, so nothing overlaps inside a wall.
 */

/** A hole through a wall, in wall-local mm: along the wall from `fromMm` to `toMm`, from `bottomMm` to `topMm`. */
export type WallCut = { fromMm: number; toMm: number; bottomMm: number; topMm: number };

type Range = [number, number];
export type WallSlice = { fromMm: number; toMm: number; polygon: Point[]; ranges: Range[] };

export type WallModel = {
  id: string;
  index: number;
  label: string;
  start: Point;
  end: Point;
  lengthMm: number;
  thicknessMm: number;
  heightMm: number;
  angleDeg: number;
  /** Rotation about world Y that turns local +X onto the wall direction. */
  rotationY: number;
  /** Local +Z × inwardSign points into the room. */
  inwardSign: 1 | -1;
  outline: Point[];
  slices: WallSlice[];
  mesh: MeshData;
  /** Changes whenever the generated geometry would change (used to reuse GPU buffers). */
  key: string;
};

export const openingCut = (o: Pick<Opening, "offsetMm" | "widthMm" | "sillHeightMm" | "heightMm">): WallCut => ({
  fromMm: o.offsetMm,
  toMm: o.offsetMm + o.widthMm,
  bottomMm: o.sillHeightMm,
  topMm: o.sillHeightMm + o.heightMm,
});

/** Splits a wall's plan outline at the cuts. The first and last slices reach the mitred corners. */
export function wallSlices(wall: Wall, outline: Point[], heightMm: number, cuts: WallCut[]): WallSlice[] {
  const dir = wallDirection(wall);
  const sorted = [...cuts].sort((a, b) => a.fromMm - b.fromMm);
  const intervals: { from: number; to: number; ranges: Range[] }[] = [];
  let cursor = -Infinity;
  for (const cut of sorted) {
    if (cut.fromMm > cursor) intervals.push({ from: cursor, to: cut.fromMm, ranges: [[0, heightMm]] });
    intervals.push({
      from: cut.fromMm,
      to: cut.toMm,
      ranges: subtractRanges([0, heightMm], [[cut.bottomMm, Math.min(cut.topMm, heightMm)]]),
    });
    cursor = cut.toMm;
  }
  intervals.push({ from: cursor, to: Infinity, ranges: [[0, heightMm]] });

  return intervals
    .map((iv) => ({ fromMm: iv.from, toMm: iv.to, ranges: iv.ranges, polygon: clipConvex(outline, wall.start, dir, iv.from, iv.to) }))
    .filter((s) => s.polygon.length >= 3);
}

/** Triangle mesh of a wall with its openings cut out. */
export function wallMesh(wall: Wall, slices: WallSlice[]): MeshData {
  const mesh = emptyMesh();
  const dir = wallDirection(wall);
  const along = (p: Point) => dot(sub(p, wall.start), dir);

  slices.forEach((slice, i) => {
    for (const [bottom, top] of slice.ranges) {
      pushPrism(
        mesh,
        slice.polygon,
        bottom,
        top,
        (edge) => {
          const a = slice.polygon[edge];
          const b = slice.polygon[(edge + 1) % slice.polygon.length];
          const onCut = (c: number) => Number.isFinite(c) && Math.abs(along(a) - c) < 1e-6 && Math.abs(along(b) - c) < 1e-6;
          // A face on a cut plane is hidden where the neighbouring slice is solid; the rest is a reveal (jamb).
          if (onCut(slice.fromMm) && i > 0) return subtractRanges([bottom, top], slices[i - 1].ranges);
          if (onCut(slice.toMm) && i < slices.length - 1) return subtractRanges([bottom, top], slices[i + 1].ranges);
          return [[bottom, top]];
        },
        { bottom: bottom > 0 },
      );
    }
  });
  return mesh;
}

/** Full 3D model of wall `index` (heights resolved, openings cut). `orient` comes from `orientation(walls)`. */
export function buildWallModel(walls: Wall[], index: number, orient: 1 | -1, ceilingHeightMm: number, openings: Opening[], label: string): WallModel {
  const wall = walls[index];
  const heightMm = wall.heightMm ?? ceilingHeightMm;
  const outline = wallOutline(walls, index, orient);
  const cuts = openings.filter((o) => o.wallId === wall.id).map(openingCut);
  const slices = wallSlices(wall, outline, heightMm, cuts);
  const angleDeg = wallAngleDeg(wall);
  // Local +Z after the Y rotation is (-sin θ, cos θ) on the plan: the inward normal of a clockwise loop.
  const n = inwardNormal(wall, orient);
  const localZ = { x: -Math.sin((angleDeg * Math.PI) / 180), y: Math.cos((angleDeg * Math.PI) / 180) };
  return {
    id: wall.id,
    index,
    label,
    start: wall.start,
    end: wall.end,
    lengthMm: wallLength(wall),
    thicknessMm: wall.thicknessMm,
    heightMm,
    angleDeg,
    rotationY: planRotationToWorldY(angleDeg),
    inwardSign: dot(n, localZ) >= 0 ? 1 : -1,
    outline,
    slices,
    mesh: wallMesh(wall, slices),
    key: JSON.stringify([outline, heightMm, cuts]),
  };
}

/** Plan direction pointing out of the room for a wall model. */
export const outwardOf = (wall: WallModel): Point => scale({ x: -Math.sin((wall.angleDeg * Math.PI) / 180), y: Math.cos((wall.angleDeg * Math.PI) / 180) }, -wall.inwardSign);
