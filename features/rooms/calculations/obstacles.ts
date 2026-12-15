import { add, inwardNormal, normalizeDegrees, projectOnWall, rectangleCorners, scale, wallAngleDeg, wallDirection, wallLength } from "./geometry";
import type { Obstacle, ObstacleType, Point, Wall } from "../types";

export type Mounting = "wall" | "floor" | "either";

export type ObstacleSpec = {
  label: string;
  mounting: Mounting;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  zMm: number;
};

/** Defaults per type. Wall-mounted types need a wall; `either` attaches when placed near a wall. */
export const OBSTACLE_SPECS: Record<ObstacleType, ObstacleSpec> = {
  column: { label: "Column", mounting: "floor", widthMm: 300, depthMm: 300, heightMm: 2600, zMm: 0 },
  beam: { label: "Beam", mounting: "either", widthMm: 1000, depthMm: 200, heightMm: 300, zMm: 2300 },
  pipe: { label: "Pipe", mounting: "either", widthMm: 60, depthMm: 60, heightMm: 2600, zMm: 0 },
  radiator: { label: "Radiator", mounting: "wall", widthMm: 800, depthMm: 100, heightMm: 600, zMm: 150 },
  socket: { label: "Electrical outlet", mounting: "wall", widthMm: 80, depthMm: 40, heightMm: 80, zMm: 300 },
  switch: { label: "Light switch", mounting: "wall", widthMm: 80, depthMm: 40, heightMm: 80, zMm: 1050 },
  vent: { label: "Ventilation", mounting: "wall", widthMm: 150, depthMm: 50, heightMm: 150, zMm: 2200 },
  window_sill: { label: "Window sill", mounting: "wall", widthMm: 1000, depthMm: 250, heightMm: 40, zMm: 900 },
  water_connection: { label: "Water connection", mounting: "wall", widthMm: 100, depthMm: 60, heightMm: 100, zMm: 500 },
  drainage: { label: "Drainage", mounting: "either", widthMm: 110, depthMm: 110, heightMm: 110, zMm: 0 },
  other: { label: "Custom obstacle", mounting: "floor", widthMm: 500, depthMm: 500, heightMm: 1000, zMm: 0 },
};

/** Placement in room coordinates: centre, clockwise rotation and footprint. */
export type Footprint = { center: Point; rotationDeg: number; widthMm: number; depthMm: number };

export function obstacleFootprint(obstacle: Obstacle, walls: Wall[], orient: number): Footprint {
  const wall = obstacle.wallId ? walls.find((w) => w.id === obstacle.wallId) : undefined;
  if (!wall) {
    return { center: { x: obstacle.xMm, y: obstacle.yMm }, rotationDeg: obstacle.rotationDeg, widthMm: obstacle.widthMm, depthMm: obstacle.depthMm };
  }
  const along = obstacle.xMm + obstacle.widthMm / 2;
  const inward = obstacle.yMm + obstacle.depthMm / 2;
  const center = add(add(wall.start, scale(wallDirection(wall), along)), scale(inwardNormal(wall, orient), inward));
  return { center, rotationDeg: wallAngleDeg(wall), widthMm: obstacle.widthMm, depthMm: obstacle.depthMm };
}

export const footprintCorners = (fp: Footprint) => rectangleCorners(fp.center, fp.widthMm, fp.depthMm, fp.rotationDeg);

/** Attaches an obstacle to `wall`, keeping it as close as possible to its current position. */
export function attachToWall(obstacle: Obstacle, wall: Wall, walls: Wall[], orient: number): Obstacle {
  const { center } = obstacleFootprint(obstacle, walls, orient);
  const { along } = projectOnWall(wall, center, orient);
  const len = Math.floor(wallLength(wall));
  const xMm = Math.max(0, Math.min(len - obstacle.widthMm, Math.round(along - obstacle.widthMm / 2)));
  return { ...obstacle, wallId: wall.id, xMm, yMm: 0, rotationDeg: 0 };
}

/** Turns a wall-mounted obstacle into a floor object at the same place and orientation. */
export function detachFromWall(obstacle: Obstacle, walls: Wall[], orient: number): Obstacle {
  if (!obstacle.wallId) return obstacle;
  const fp = obstacleFootprint(obstacle, walls, orient);
  return {
    ...obstacle,
    wallId: null,
    xMm: Math.round(fp.center.x),
    yMm: Math.round(fp.center.y),
    rotationDeg: Math.round(normalizeDegrees(fp.rotationDeg) * 100) / 100,
  };
}

/** Moves an obstacle so its centre is at `point` (wall-mounted objects slide along their wall). */
export function moveObstacleTo(obstacle: Obstacle, point: Point, walls: Wall[], orient: number): Obstacle {
  const wall = obstacle.wallId ? walls.find((w) => w.id === obstacle.wallId) : undefined;
  if (!wall) return { ...obstacle, xMm: Math.round(point.x), yMm: Math.round(point.y) };
  const { along } = projectOnWall(wall, point, orient);
  const len = Math.floor(wallLength(wall));
  return { ...obstacle, xMm: Math.max(0, Math.min(len - obstacle.widthMm, Math.round(along - obstacle.widthMm / 2))) };
}
