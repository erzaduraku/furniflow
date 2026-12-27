import { formatMm } from "@/features/rooms/format";
import type { Dimension3D } from "@/features/rooms/three/dimensions";
import { planRotationToWorldY, planToWorld, type Vec3 } from "@/features/rooms/three/units";

import { cabinetBox, localToPlan } from "./placement";
import type { Clearance } from "./snapping";
import type { PlacedCabinet, Placement } from "./types";

/*
 * Rendering boundary of the layout: plan placement → Three.js transform. A cabinet's parts are rendered in a group
 * at the cabinet origin rotated about Y, so part boxes come straight from the engine (`partToBox`) and are never
 * resized in the scene: the configuration stays the only source of geometry.
 */

export type WorldTransform = { position: Vec3; rotationY: number };

export const placementToWorld = (p: Placement): WorldTransform => ({
  position: planToWorld({ x: p.xMm, y: p.yMm }, p.elevationMm),
  rotationY: planRotationToWorldY(p.rotationDeg),
});

/** World point of a cabinet-space point (x along the width, y up from the cabinet bottom, z back → front). */
export function cabinetWorldPoint(c: PlacedCabinet, x: number, y: number, z: number): Vec3 {
  return planToWorld(localToPlan(c.placement, x, z), c.placement.elevationMm + y);
}

/** Width, depth and height labels of a cabinet plus its free distances to walls and neighbours. */
export function cabinetDimensions(c: PlacedCabinet, clearances: Clearance[]): Dimension3D[] {
  const box = cabinetBox(c);
  const w = box.widthMm;
  const d = box.depthMm;
  const h = box.topMm - box.bottomMm;
  const lift = h + 40;
  const dims: Dimension3D[] = [
    { key: `${c.id}:w`, kind: "obstacle", label: `Gj ${formatMm(w)}`, position: cabinetWorldPoint(c, w / 2, lift, d), line: [cabinetWorldPoint(c, 0, lift, d), cabinetWorldPoint(c, w, lift, d)] },
    { key: `${c.id}:d`, kind: "obstacle", label: `Th ${formatMm(d)}`, position: cabinetWorldPoint(c, w, lift, d / 2), line: [cabinetWorldPoint(c, w, lift, 0), cabinetWorldPoint(c, w, lift, d)] },
    { key: `${c.id}:h`, kind: "height", label: `L ${formatMm(h)}`, position: cabinetWorldPoint(c, w + 30, h / 2, d), line: [cabinetWorldPoint(c, w + 30, 0, d), cabinetWorldPoint(c, w + 30, h, d)] },
  ];
  if (box.bottomMm > 0) {
    dims.push({ key: `${c.id}:e`, kind: "height", label: `↑ ${formatMm(box.bottomMm)}`, position: cabinetWorldPoint(c, w / 2, -box.bottomMm / 2, d), line: [cabinetWorldPoint(c, w / 2, -box.bottomMm, d), cabinetWorldPoint(c, w / 2, 0, d)] });
  }
  for (const cl of clearances) {
    if (cl.mm < 1) continue;
    const a = planToWorld(cl.from, cl.heightMm);
    const b = planToWorld(cl.to, cl.heightMm);
    dims.push({ key: `${c.id}:${cl.side}`, kind: "wall", label: formatMm(cl.mm), position: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], line: [a, b] });
  }
  return dims;
}
