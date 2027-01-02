import { mmToWorld, type Vec3 } from "@/features/rooms/three/units";

import type { CabinetPart, PartGroup } from "./types";

/*
 * Rendering boundary: turns calculated parts (mm, cabinet space) into Three.js boxes (world units, same axes as the
 * room viewer). Only here are millimeters converted. A unit box geometry scaled by `size` is shared by all parts.
 */

export type PartBox = { key: string; center: Vec3; size: Vec3 };

/** Direction each group moves in the exploded view (mm at factor 1). */
const EXPLODE: Record<PartGroup, Vec3> = {
  carcass: [0, 0, 0],
  back: [0, 0, -250],
  interior: [0, 0, 120],
  fronts: [0, 0, 400],
  drawers: [0, 0, 250],
  base: [0, -120, 0],
  hardware: [0, 0, 400],
};

function explodeOffset(part: CabinetPart): Vec3 {
  const base = EXPLODE[part.group];
  // On the second arm of an L-shaped corner the parts come off sideways, and its side towards the front.
  if (part.facing) return [Math.abs(base[2]) * (part.facing === "left" ? -1 : 1), 0, 0];
  if (part.type.startsWith("side_") && part.size.z < part.size.x) return [0, 0, 200];
  if (part.type === "side_left") return [-200, 0, 0];
  if (part.type === "side_right") return [200, 0, 0];
  if (part.type === "top" || part.type === "rail_front" || part.type === "rail_back") return [0, 200, 0];
  if (part.type === "bottom") return [0, -60, 0];
  return base;
}

/** World-space box of a part. `explode` in [0, 1] moves parts apart without changing their sizes. */
export function partToBox(part: CabinetPart, explode = 0): PartBox {
  const [ox, oy, oz] = explodeOffset(part).map((v) => v * explode);
  return {
    key: part.key,
    center: [
      mmToWorld(part.position.x + part.size.x / 2 + ox),
      mmToWorld(part.position.y + part.size.y / 2 + oy),
      mmToWorld(part.position.z + part.size.z / 2 + oz),
    ],
    size: [mmToWorld(part.size.x), mmToWorld(part.size.y), mmToWorld(part.size.z)],
  };
}
