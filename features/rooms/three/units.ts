import type { Point } from "../types";

/*
 * 3D coordinate system
 * --------------------
 * The room document is the only source of geometry (integer millimeters, x right / y down on the plan).
 * Three.js world units are meters: 1000 mm = 1 unit. The plan maps onto the floor plane without mirroring:
 *   world X = plan x / 1000,  world Z = plan y / 1000,  world Y = height above the floor / 1000 (up).
 * Seen from above (camera looking down with -Z up on screen) the 3D room matches the 2D plan.
 * Every conversion goes through this module; canvas pixels are never used in 3D.
 */

export const MM_PER_WORLD_UNIT = 1000;

export type Vec3 = [number, number, number];

export const mmToWorld = (mm: number) => mm / MM_PER_WORLD_UNIT;
export const worldToMm = (units: number) => units * MM_PER_WORLD_UNIT;

/** Plan point (mm) at `heightMm` above the floor → world position. */
export const planToWorld = (point: Point, heightMm = 0): Vec3 => [mmToWorld(point.x), mmToWorld(heightMm), mmToWorld(point.y)];

/** World position → plan point and height (mm). */
export const worldToPlan = ([x, y, z]: Vec3) => ({ point: { x: worldToMm(x), y: worldToMm(z) }, heightMm: worldToMm(y) });

/**
 * Plan rotation (clockwise degrees, as stored) → rotation about the world Y axis (radians).
 * With +Z pointing "down" on the plan, a clockwise plan turn is a negative turn about +Y.
 */
export const planRotationToWorldY = (rotationDeg: number) => (-rotationDeg * Math.PI) / 180;
