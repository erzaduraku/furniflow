import type { Opening, RoomDocument } from "@/features/rooms/types";
import { defaultDims, shapeWalls } from "@/lib/kitchen/room-shapes";

export function idFactory() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}

/** Rectangular kitchen: window over the water connection on wall A, door on wall D (bottom). */
export function kitchenRoom(a: number, b: number, options: { sill?: number; water?: boolean; openings?: Opening[] } = {}): RoomDocument {
  const id = idFactory();
  const walls = shapeWalls("rectangle", defaultDims("rectangle", a, b), 100, id);
  return {
    id: id(),
    projectId: id(),
    name: "Kuzhina",
    roomType: "kitchen",
    ceilingHeightMm: 2600,
    walls,
    openings: options.openings ?? [
      { id: id(), wallId: walls[0].id, type: "window", offsetMm: 1000, widthMm: 1200, heightMm: 1200, sillHeightMm: options.sill ?? 1000, swing: null, opensInward: true },
      { id: id(), wallId: walls[2].id, type: "door", offsetMm: 400, widthMm: 900, heightMm: 2100, sillHeightMm: 0, swing: "left", opensInward: true },
    ],
    obstacles:
      options.water === false
        ? []
        : [{ id: id(), type: "water_connection", label: null, wallId: walls[0].id, xMm: 1550, yMm: 0, zMm: 500, widthMm: 100, depthMm: 60, heightMm: 100, rotationDeg: 0 }],
  };
}
