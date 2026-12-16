import type { RoomModel } from "./room-model";
import { mmToWorld, type Vec3 } from "./units";

export type Box3 = { min: Vec3; max: Vec3 };

/** World-space box around the whole room, walls included. */
export function roomBox(model: RoomModel): Box3 {
  const b = model.outerBounds;
  return { min: [mmToWorld(b.minX), 0, mmToWorld(b.minY)], max: [mmToWorld(b.maxX), mmToWorld(model.maxHeightMm), mmToWorld(b.maxY)] };
}

export type CameraFrame = {
  target: Vec3;
  position: Vec3;
  radius: number;
  /** Perspective distance from the target. */
  distance: number;
  /** Orthographic zoom (pixels per world unit) for a viewport of the given size. */
  orthoZoom: number;
  near: number;
  far: number;
  minDistance: number;
  maxDistance: number;
};

/** Default viewing direction: from the front-right, above the room. */
export const DEFAULT_VIEW_DIRECTION: Vec3 = [0.75, 1, 1.1];

/**
 * Camera placement that shows the whole box for a viewport of `width` × `height` pixels, using the
 * bounding sphere so the room fits from any orbit angle.
 */
export function frameBox(box: Box3, fovDeg: number, width: number, height: number, direction: Vec3 = DEFAULT_VIEW_DIRECTION, margin = 1.1): CameraFrame {
  const target: Vec3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  const radius = Math.max(Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) / 2, 0.1);
  const aspect = width > 0 && height > 0 ? width / height : 1;
  const vHalf = (fovDeg * Math.PI) / 360;
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  const distance = (radius * margin) / Math.sin(Math.min(vHalf, hHalf));
  const len = Math.hypot(...direction) || 1;
  const position: Vec3 = [
    target[0] + (direction[0] / len) * distance,
    target[1] + (direction[1] / len) * distance,
    target[2] + (direction[2] / len) * distance,
  ];
  const orthoZoom = Math.min(width || 1, height || 1) / (2 * radius * margin);
  return {
    target,
    position,
    radius,
    distance,
    orthoZoom,
    near: Math.max(0.01, radius / 1000),
    far: distance + radius * 20,
    minDistance: Math.min(0.3, radius / 4),
    maxDistance: distance * 4,
  };
}
