import type { OpeningModel } from "./room-model";
import { mmToWorld, type Vec3 } from "./units";

/*
 * Door and window parts in the opening's local frame (origin = centre of the hole, +X along the wall,
 * +Y up, +Z × inwardSign into the room). Frame profiles are visual constants; outer sizes always equal the
 * opening's own width and height, so nothing extends beyond the hole in the wall.
 */

export type PartMaterial = "doorFrame" | "doorLeaf" | "windowFrame" | "glass";
export type OpeningPart = { key: string; material: PartMaterial; position: Vec3; size: Vec3 };

const DOOR_FRAME_MM = 50;
const DOOR_LEAF_MM = 40;
const WINDOW_FRAME_MM = 60;
const WINDOW_FRAME_DEPTH_MM = 70;
const GLASS_MM = 8;

const box = (key: string, material: PartMaterial, x: number, y: number, z: number, w: number, h: number, d: number): OpeningPart => ({
  key,
  material,
  position: [mmToWorld(x), mmToWorld(y), mmToWorld(z)],
  size: [mmToWorld(w), mmToWorld(h), mmToWorld(d)],
});

/** Jambs and head (+ sill when `closed`) of a frame of profile `f` and depth `d`, filling the opening. */
function frame(o: OpeningModel, material: PartMaterial, f: number, d: number, z: number, closed: boolean): OpeningPart[] {
  const w = o.widthMm;
  const h = o.heightMm;
  const parts = [
    box("jamb-start", material, -w / 2 + f / 2, 0, z, f, h, d),
    box("jamb-end", material, w / 2 - f / 2, 0, z, f, h, d),
    box("head", material, 0, h / 2 - f / 2, z, w - 2 * f, f, d),
  ];
  if (closed) parts.push(box("sill", material, 0, -h / 2 + f / 2, z, w - 2 * f, f, d));
  return parts;
}

export function doorParts(o: OpeningModel): OpeningPart[] {
  const t = o.thicknessMm;
  const f = Math.min(DOOR_FRAME_MM, o.widthMm / 4, o.heightMm / 4);
  const parts = frame(o, "doorFrame", f, t, 0, false);
  const clear = o.widthMm - 2 * f;
  const leafH = o.heightMm - f;
  const leafY = -o.heightMm / 2 + leafH / 2;
  const leafT = Math.min(DOOR_LEAF_MM, t);
  const intoRoom = o.inwardSign;
  // Hinged leaves are shown open at 90°, on the side they open to (same as the 2D swing arc).
  const swingDir = o.opensInward ? intoRoom : -intoRoom;
  const hingeFace = swingDir * (t / 2);

  const hinged = (key: string, hingeX: number, towards: 1 | -1, width: number) =>
    box(key, "doorLeaf", hingeX + (towards * leafT) / 2, leafY, hingeFace + (swingDir * width) / 2, leafT, leafH, width);

  switch (o.swing) {
    case "left":
      parts.push(hinged("leaf", -clear / 2, 1, clear));
      break;
    case "right":
      parts.push(hinged("leaf", clear / 2, -1, clear));
      break;
    case "double":
      parts.push(hinged("leaf-start", -clear / 2, 1, clear / 2), hinged("leaf-end", clear / 2, -1, clear / 2));
      break;
    case "sliding": {
      // Two panels on separate tracks, half open.
      const panelT = Math.min(DOOR_LEAF_MM, t / 3);
      parts.push(
        box("panel-a", "doorLeaf", -clear / 4, leafY, intoRoom * (t / 6), clear / 2, leafH, panelT),
        box("panel-b", "doorLeaf", clear / 4, leafY, -intoRoom * (t / 6), clear / 2, leafH, panelT),
      );
      break;
    }
    default:
      break; // "none": frame only
  }
  return parts;
}

export function windowParts(o: OpeningModel): OpeningPart[] {
  const f = Math.min(WINDOW_FRAME_MM, o.widthMm / 4, o.heightMm / 4);
  const d = Math.min(WINDOW_FRAME_DEPTH_MM, o.thicknessMm);
  return [
    ...frame(o, "windowFrame", f, d, 0, true),
    box("glass", "glass", 0, 0, 0, o.widthMm - 2 * f, o.heightMm - 2 * f, Math.min(GLASS_MM, d)),
  ];
}

/** Passages and other openings are plain holes. */
export function openingParts(o: OpeningModel): OpeningPart[] {
  if (o.type === "door") return doorParts(o);
  if (o.type === "window") return windowParts(o);
  return [];
}
