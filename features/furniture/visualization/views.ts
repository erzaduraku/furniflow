import { DEFAULT_VIEW_DIRECTION, frameBox, roomBox } from "@/features/rooms/three/camera";
import type { RoomModel } from "@/features/rooms/three/room-model";
import { planToWorld, type Vec3 } from "@/features/rooms/three/units";
import { outwardOf } from "@/features/rooms/three/wall-geometry";
import { pointInPolygon } from "@/features/rooms/calculations/geometry";
import type { Point } from "@/features/rooms/types";

/*
 * Camera presets, automatic presentation views and the light placement derived from the room model. Pure functions so
 * they are tested without WebGL.
 */

export type Projection = "perspective" | "orthographic";
export type OrthoView = "front" | "side" | "top";

/** A camera position the user can return to (world units). */
export type SavedView = { id: string; name: string; position: Vec3; target: Vec3; fov: number; projection: Projection; builtIn: boolean };

/** Directions from the room centre to the camera. Front looks along −Z (from the plan's bottom edge), side along −X. */
export const ORTHO_DIRECTIONS: Record<OrthoView, Vec3> = {
  front: [0, 0, 1],
  side: [1, 0, 0],
  // A tiny Z component keeps the camera's up vector defined when looking straight down.
  top: [0, 1, 0.0001],
};

export const DEFAULT_FOV = 45;
export const PRESENTATION_EYE_MM = 1600;
const CORNER_INSET_MM = 450;

export function centroid(points: Point[]): Point {
  const n = points.length || 1;
  return points.reduce((acc, p) => ({ x: acc.x + p.x / n, y: acc.y + p.y / n }), { x: 0, y: 0 });
}

/** Overview plus one eye-level view from each room corner (at most four), looking at the room centre. */
export function defaultViews(model: RoomModel, aspect = 16 / 9): SavedView[] {
  const box = roomBox(model);
  const overview = frameBox(box, DEFAULT_FOV, 1600, 1600 / aspect, DEFAULT_VIEW_DIRECTION);
  const views: SavedView[] = [
    { id: "builtin:overview", name: "Pamja e përgjithshme", position: overview.position, target: overview.target, fov: DEFAULT_FOV, projection: "perspective", builtIn: true },
  ];
  const c = centroid(model.polygon);
  const eye = Math.min(PRESENTATION_EYE_MM, model.ceilingHeightMm - 200);
  const target = planToWorld(c, Math.min(900, model.ceilingHeightMm / 2));
  const corners = [...model.polygon]
    .map((p, i) => ({ p, i, d: Math.hypot(p.x - c.x, p.y - c.y) }))
    .sort((a, b) => b.d - a.d)
    .slice(0, 4)
    .sort((a, b) => a.i - b.i);
  for (const [n, { p, d }] of corners.entries()) {
    if (d < CORNER_INSET_MM * 2) continue;
    const k = CORNER_INSET_MM / d;
    const at = { x: p.x + (c.x - p.x) * k, y: p.y + (c.y - p.y) * k };
    if (!pointInPolygon(at, model.polygon, 0)) continue;
    views.push({ id: `builtin:corner-${n + 1}`, name: `Këndi ${n + 1} (në lartësinë e syve)`, position: planToWorld(at, eye), target, fov: 60, projection: "perspective", builtIn: true });
  }
  return views;
}

/**
 * Walls that stand between an outside camera and the room (the camera is on the wall's outer side). Hiding them gives a
 * clear "dollhouse" view; a camera inside the room hides nothing.
 */
export function wallsFacingCamera(model: RoomModel, camera: Point): string[] {
  if (pointInPolygon(camera, model.polygon, 0)) return [];
  return model.walls
    .filter((w) => {
      const out = outwardOf(w);
      return (camera.x - w.start.x) * out.x + (camera.y - w.start.y) * out.y > 0;
    })
    .map((w) => w.id);
}

/** Ceiling lamp positions: a grid of up to 2 × 2 points inside the room, just below the ceiling (world units). */
export function lampPositions(model: RoomModel): Vec3[] {
  const b = model.innerBounds;
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  const nx = w > 3500 ? 2 : 1;
  const ny = h > 3500 ? 2 : 1;
  const out: Vec3[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const p = { x: b.minX + (w * (i + 0.5)) / nx, y: b.minY + (h * (j + 0.5)) / ny };
      if (pointInPolygon(p, model.polygon, 0)) out.push(planToWorld(p, model.ceilingHeightMm - 80));
    }
  }
  if (out.length === 0) out.push(planToWorld(centroid(model.polygon), model.ceilingHeightMm - 80));
  return out;
}

/** Daylight entering through windows (at most four): a light outside each window aimed into the room. */
export function windowLights(model: RoomModel, limit = 4): { position: Vec3; target: Vec3 }[] {
  return model.openings
    .filter((o) => o.type === "window")
    .slice(0, limit)
    .flatMap((o) => {
      const wall = model.walls.find((w) => w.id === o.wallId);
      if (!wall) return [];
      const out = outwardOf(wall);
      const center = { x: o.center[0], z: o.center[2] };
      const y = o.center[1];
      const position: Vec3 = [center.x + out.x * 1.5, y + 0.6, center.z + out.y * 1.5];
      const target: Vec3 = [center.x - out.x * 2, 0, center.z - out.y * 2];
      return [{ position, target }];
    });
}
