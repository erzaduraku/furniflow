import type { Point } from "../types";

/*
 * Coordinate system
 * -----------------
 * World (room) coordinates are integer millimeters: x grows to the right, y grows downwards, matching the
 * screen so plans are never mirrored. The origin is the first corner of a newly created room.
 * Wall start/end points describe the INNER face of each wall; thickness extends outwards.
 *
 * The canvas only ever receives screen pixels computed with `worldToScreen`. The viewport is UI state:
 *   screen = world * scale + offset        (scale = pixels per millimeter, offset = screen position of origin)
 * Pixels are never stored in the room document.
 */

export type Viewport = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export const MIN_SCALE = 0.01; // 1 px = 100 mm
export const MAX_SCALE = 2; // 1 mm = 2 px

export const clampScale = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export function mmToPixels(mm: number, scale: number): number {
  return mm * scale;
}

export function pixelsToMm(px: number, scale: number): number {
  return px / scale;
}

export function worldToScreen(point: Point, viewport: Viewport): Point {
  return { x: point.x * viewport.scale + viewport.x, y: point.y * viewport.scale + viewport.y };
}

export function screenToWorld(point: Point, viewport: Viewport): Point {
  return { x: (point.x - viewport.x) / viewport.scale, y: (point.y - viewport.y) / viewport.scale };
}

/** Zooms by `factor` keeping the world point under `anchor` (screen) fixed. */
export function zoomAt(viewport: Viewport, anchor: Point, factor: number): Viewport {
  const scale = clampScale(viewport.scale * factor);
  const world = screenToWorld(anchor, viewport);
  return { scale, x: anchor.x - world.x * scale, y: anchor.y - world.y * scale };
}

/** Viewport that shows `bounds` centered in `size` with `padding` pixels around it. */
export function fitBounds(bounds: Bounds, size: Size, padding = 48): Viewport {
  const width = Math.max(bounds.maxX - bounds.minX, 1);
  const height = Math.max(bounds.maxY - bounds.minY, 1);
  const availableW = Math.max(size.width - padding * 2, 1);
  const availableH = Math.max(size.height - padding * 2, 1);
  const scale = clampScale(Math.min(availableW / width, availableH / height));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return { scale, x: size.width / 2 - cx * scale, y: size.height / 2 - cy * scale };
}

/** Rounds to the nearest multiple of `step` millimeters (integer result). */
export function snapValue(value: number, step: number): number {
  if (step <= 0) return Math.round(value);
  return Math.round(Math.round(value / step) * step);
}

/** Snaps to the grid when enabled; always returns whole millimeters. */
export function snapPoint(point: Point, step: number, enabled: boolean): Point {
  return enabled
    ? { x: snapValue(point.x, step), y: snapValue(point.y, step) }
    : { x: Math.round(point.x), y: Math.round(point.y) };
}

/** Grid spacing in mm that stays at least `minPixels` apart on screen (multiples of the base step). */
export function visibleGridStep(baseStepMm: number, scale: number, minPixels = 8): number {
  let step = baseStepMm;
  // 1-2-5 style progression: 10 → 50 → 100 → 500 → 1000 …
  while (mmToPixels(step, scale) < minPixels) step *= String(step).startsWith("5") ? 2 : 5;
  return step;
}
