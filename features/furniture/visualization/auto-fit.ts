import type { Box3 } from "@/features/rooms/three/camera";
import { planToWorld } from "@/features/rooms/three/units";

import { boxCorners, cabinetBox } from "../layout/placement";
import type { LayoutDocument } from "../layout/types";

/*
 * Automatic camera framing of the furniture editor. Pure, so it is tested without WebGL.
 */

const finite = (b: Box3) => [...b.min, ...b.max].every(Number.isFinite);

/**
 * World box around the room and every placed cabinet (cabinets can stand partly outside the room's walls). Falls back
 * to the room box when a cabinet yields non-finite coordinates, so the camera is never sent to NaN.
 */
export function contentBox(room: Box3, layout: Pick<LayoutDocument, "cabinets"> | null): Box3 {
  const min = [...room.min] as Box3["min"];
  const max = [...room.max] as Box3["max"];
  for (const c of layout?.cabinets ?? []) {
    const box = cabinetBox(c);
    for (const corner of boxCorners(box)) {
      const lo = planToWorld(corner, box.bottomMm);
      const hi = planToWorld(corner, box.topMm);
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], lo[i], hi[i]);
        max[i] = Math.max(max[i], lo[i], hi[i]);
      }
    }
  }
  const box = { min, max };
  return finite(box) ? box : room;
}

/**
 * Whether the camera should frame the content again: on load (no previous count yet) and when the first cabinet is
 * added to an empty room. Later edits never move the camera.
 */
export function shouldAutoFit(previousCount: number | null, count: number): boolean {
  if (previousCount === null) return true;
  return previousCount === 0 && count > 0;
}
