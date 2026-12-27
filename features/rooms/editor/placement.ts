import { snapValue } from "../calculations/coordinates";
import { orientation, pointInPolygon, polygonOf, wallLength } from "../calculations/geometry";
import { nearestWall } from "../calculations/hit-test";
import { OBSTACLE_SPECS } from "../calculations/obstacles";
import { centeredOffset, findFreeOffset, openingPlacementError } from "../calculations/openings";
import { newId } from "../calculations/walls";
import { anOpening, noFreeSpace } from "../labels";
import { WALL_SNAP_DISTANCE_MM } from "../tools/tool-config";
import type { ObstacleType, Point, RoomDocument } from "../types";
import { addObstacle, addOpening, newObstacle, newOpening } from "./document-ops";

export type PlacementResult = { doc: RoomDocument; id: string } | { error: string };

type Options = { snapMm: number; wallToleranceMm: number; id?: string };

/** Places a door or window on the wall under `point`, centred on it; slides to free space if needed. */
export function placeOpening(doc: RoomDocument, type: "door" | "window", point: Point, options: Options): PlacementResult {
  const hit = nearestWall(doc.walls, point, options.wallToleranceMm);
  if (!hit) return { error: `Kliko mbi një mur për të vendosur ${anOpening(type)}.` };
  const id = options.id ?? newId();
  const draft = newOpening(type, hit.wall.id, 0, id);
  const len = wallLength(hit.wall);
  if (draft.widthMm > len) return { error: `Muri është shumë i shkurtër për ${anOpening(type)} ${draft.widthMm} mm.` };
  let offset = centeredOffset(hit.along, draft.widthMm, len, options.snapMm);
  if (openingPlacementError({ ...draft, offsetMm: offset }, hit.wall, doc.openings)) {
    const free = findFreeOffset(hit.wall, doc.openings, draft.widthMm, offset);
    if (free === null) return { error: noFreeSpace(type) };
    offset = free;
  }
  const opening = { ...draft, offsetMm: offset };
  const error = openingPlacementError(opening, hit.wall, doc.openings);
  return error ? { error } : { doc: addOpening(doc, opening), id };
}

/** Places a room element. Wall-mounted types attach to the nearest wall; floor types must be inside the room. */
export function placeObstacle(doc: RoomDocument, type: ObstacleType, point: Point, options: Options): PlacementResult {
  const spec = OBSTACLE_SPECS[type];
  const id = options.id ?? newId();
  const attachDistance = spec.mounting === "wall" ? WALL_SNAP_DISTANCE_MM : options.wallToleranceMm;
  const hit = spec.mounting === "floor" ? null : nearestWall(doc.walls, point, attachDistance);

  if (hit) {
    const len = Math.floor(wallLength(hit.wall));
    if (spec.widthMm > len) return { error: `${spec.label}: muri është shumë i shkurtër.` };
    const raw = options.snapMm > 0 ? snapValue(hit.along - spec.widthMm / 2, options.snapMm) : Math.round(hit.along - spec.widthMm / 2);
    const obstacle = { ...newObstacle(type, { x: Math.max(0, Math.min(len - spec.widthMm, raw)), y: 0 }, id), wallId: hit.wall.id };
    return { doc: addObstacle(doc, obstacle), id };
  }
  if (spec.mounting === "wall") return { error: `${spec.label}: kliko pranë një muri.` };

  const center = { x: snapValue(point.x, options.snapMm), y: snapValue(point.y, options.snapMm) };
  if (doc.walls.length < 3 || orientation(doc.walls) === 0 || !pointInPolygon(center, polygonOf(doc.walls))) {
    return { error: "Kliko brenda dhomës për ta vendosur këtë element." };
  }
  return { doc: addObstacle(doc, newObstacle(type, center, id)), id };
}
