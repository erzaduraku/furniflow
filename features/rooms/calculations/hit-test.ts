import { distance, distanceToSegment, orientation, pointInPolygon, projectOnWall, wallLength, wallOutline } from "./geometry";
import { footprintCorners, obstacleFootprint } from "./obstacles";
import type { Point, RoomDocument, SelectionItem, Wall } from "../types";

// Hit testing runs in room millimeters, so Konva nodes stay purely presentational.
// `toleranceMm` is the pointer slop converted from pixels with `pixelsToMm`.

export function hitTest(doc: RoomDocument, point: Point, toleranceMm: number): SelectionItem | null {
  const { walls } = doc;
  const orient = orientation(walls);

  for (const wall of walls) {
    if (distance(point, wall.start) <= toleranceMm * 1.5) return { kind: "corner", id: wall.id };
  }

  for (let i = doc.obstacles.length - 1; i >= 0; i--) {
    const ob = doc.obstacles[i];
    const corners = footprintCorners(obstacleFootprint(ob, walls, orient));
    if (pointInPolygon(point, corners, toleranceMm / 2)) return { kind: "obstacle", id: ob.id };
  }

  for (const o of doc.openings) {
    const wall = walls.find((w) => w.id === o.wallId);
    if (!wall) continue;
    const { along, inward } = projectOnWall(wall, point, orient || 1);
    if (along >= o.offsetMm && along <= o.offsetMm + o.widthMm && inward <= toleranceMm && inward >= -wall.thicknessMm - toleranceMm) {
      return { kind: "opening", id: o.id };
    }
  }

  for (let i = 0; i < walls.length; i++) {
    const wall = walls[i];
    if (pointInPolygon(point, wallOutline(walls, i, orient), 0) || distanceToSegment(point, wall.start, wall.end) <= toleranceMm) {
      return { kind: "wall", id: wall.id };
    }
  }
  return null;
}

export type WallHit = { wall: Wall; index: number; along: number; inward: number; distance: number };

/** Closest wall whose inner face is within `maxDistanceMm` of `point` (projection clamped to the wall). */
export function nearestWall(walls: Wall[], point: Point, maxDistanceMm: number): WallHit | null {
  const orient = orientation(walls) || 1;
  let best: WallHit | null = null;
  walls.forEach((wall, index) => {
    const d = distanceToSegment(point, wall.start, wall.end);
    if (d > maxDistanceMm || (best && d >= best.distance)) return;
    const { along, inward } = projectOnWall(wall, point, orient);
    best = { wall, index, along: Math.max(0, Math.min(wallLength(wall), along)), inward, distance: d };
  });
  return best;
}
