import { BufferAttribute, ExtrudeGeometry, Shape } from "three";

import type { CabinetPart } from "@/engines/cabinet";
import { mmToWorld } from "@/features/rooms/three/units";

import { boxProjectedUVs, type Axis } from "./finishes";

type Board = Pick<CabinetPart, "size"> & { notch: NonNullable<CabinetPart["notch"]> };

export const hasNotch = <T extends Pick<CabinetPart, "notch">>(part: T): part is T & { notch: NonNullable<T["notch"]> } => part.notch !== undefined;

/** A flat board with a corner cut out at its front, in its real size (metres) around its middle, like the boxes of the other parts. */
export function notchedBoard({ size, notch }: Board, grainAxis: Axis | null = null, tileMm = 1000): ExtrudeGeometry {
  const [w, d, x, z] = [size.x, size.z, notch.x, notch.z].map(mmToWorld);
  const mirror = notch.side === "left" ? -1 : 1;
  // Drawn with the front edge down, because the turn below leads the shape's y to -z.
  const points = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, z - d / 2], [w / 2 - x, z - d / 2], [w / 2 - x, -d / 2], [-w / 2, -d / 2]];
  const shape = new Shape();
  points.forEach(([px, py], i) => (i === 0 ? shape.moveTo(px * mirror, py) : shape.lineTo(px * mirror, py)));
  shape.closePath();
  const thickness = mmToWorld(size.y);
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2).translate(0, -thickness / 2, 0);
  geometry.setAttribute("uv", new BufferAttribute(boxProjectedUVs(geometry.attributes.position.array, geometry.attributes.normal.array, tileMm, grainAxis), 2));
  return geometry;
}
