import { orientation, pointAlongWall, roomBounds, wallDirection, wallLength } from "@/features/rooms/calculations/geometry";
import { attachToWall } from "@/features/rooms/calculations/obstacles";
import { findFreeOffset } from "@/features/rooms/calculations/openings";
import { addObstacle, addOpening, newObstacle, newOpening, setObstacleWall, updateOpening } from "@/features/rooms/editor/document-ops";
import type { ObstacleType, RoomDocument, SelectionItem, Wall } from "@/features/rooms/types";

/** Adding and moving doors, windows and connections in step 2: always on a wall with room for them. */

export type NewItem = "door" | "window" | Extract<ObstacleType, "water_connection" | "radiator" | "column" | "socket">;

/** Windows this high leave space for the worktop and the tap. */
const WINDOW_SILL_MM = 1000;

export type Added = { doc: RoomDocument; item: SelectionItem } | null;

/** Doors go to the wall opposite the main one, everything else to the main wall first. */
function wallsFor(doc: RoomDocument, type: NewItem): Wall[] {
  if (type !== "door" || doc.walls.length < 4) return doc.walls;
  const opposite = doc.walls[doc.walls.length - 2];
  return [opposite, ...doc.walls.filter((w) => w !== opposite)];
}

export function addItem(doc: RoomDocument, type: NewItem): Added {
  if (type === "column") {
    const bounds = roomBounds(doc.walls);
    if (!bounds) return null;
    const column = newObstacle("column", { x: bounds.minX + 150, y: bounds.maxY - 150 });
    return { doc: addObstacle(doc, { ...column, heightMm: doc.ceilingHeightMm }), item: { kind: "obstacle", id: column.id } };
  }
  if (type === "door" || type === "window") {
    const opening = { ...newOpening(type, doc.walls[0].id, 0), ...(type === "window" ? { sillHeightMm: WINDOW_SILL_MM } : {}) };
    for (const wall of wallsFor(doc, type)) {
      const length = wallLength(wall);
      const preferred = type === "door" ? 400 : Math.round((length - opening.widthMm) / 2 / 10) * 10;
      const offsetMm = findFreeOffset(wall, doc.openings, opening.widthMm, preferred);
      if (offsetMm === null) continue;
      return { doc: addOpening(doc, { ...opening, wallId: wall.id, offsetMm }), item: { kind: "opening", id: opening.id } };
    }
    return null;
  }
  // Water is usually under the window.
  const window = type === "water_connection" || type === "radiator" ? doc.openings.find((o) => o.type === "window") : undefined;
  const wall = doc.walls.find((w) => w.id === window?.wallId) ?? doc.walls[0];
  const at = window ? window.offsetMm + window.widthMm / 2 : wallLength(wall) / 2;
  const obstacle = attachToWall(newObstacle(type, pointAlongWall(wall, at)), wall, doc.walls, orientation(doc.walls));
  return { doc: addObstacle(doc, obstacle), item: { kind: "obstacle", id: obstacle.id } };
}

/** Moves an item to another wall; the same document when that wall has no room for it. */
export function moveToWall(doc: RoomDocument, item: SelectionItem, wallId: string): RoomDocument {
  if (item.kind === "obstacle") return setObstacleWall(doc, item.id, wallId);
  const opening = doc.openings.find((o) => o.id === item.id);
  const wall = doc.walls.find((w) => w.id === wallId);
  const offsetMm = opening && wall ? findFreeOffset(wall, doc.openings, opening.widthMm, opening.offsetMm, opening.id) : null;
  return offsetMm === null ? doc : updateOpening(doc, item.id, { wallId, offsetMm });
}

/** Which corner a wall's distances are measured from, as seen on the plan. */
export function startCorner(wall: Wall): "majtas" | "djathtas" | "lart" | "poshtë" {
  const d = wallDirection(wall);
  if (Math.abs(d.x) >= Math.abs(d.y)) return d.x > 0 ? "majtas" : "djathtas";
  return d.y > 0 ? "lart" : "poshtë";
}
