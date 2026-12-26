import { describe, expect, it } from "vitest";

import { generateCountertops } from "@/features/furniture/layout/countertops";
import { newRoomObject } from "@/features/furniture/layout/objects";
import { newCabinet } from "@/features/furniture/layout/ops";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { pointInPolygon } from "@/features/rooms/calculations/geometry";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import type { RoomDocument } from "@/features/rooms/types";
import { buildStopScene, clearPath, computeStops, fovToFit, isFree, pickRoom, routeBetween, type StopScene } from "@/features/walkin/stops";
import { STOP_KEYS } from "@/features/walkin/types";

const uuid = () => crypto.randomUUID();

function room(openings: RoomDocument["openings"] = []): RoomDocument {
  let w = 0;
  return { id: uuid(), projectId: uuid(), name: "Kuzhina", roomType: "kitchen", ceilingHeightMm: 2600, walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`), openings, obstacles: [] };
}

const cabinet = (type: Parameters<typeof newCabinet>[0], x: number) => newCabinet(type, uuid(), type, { xMm: x, yMm: 0 });

function layout(cabinets: PlacedCabinet[], withTable = false): LayoutDocument {
  const doc: LayoutDocument = { projectId: uuid(), roomId: uuid(), cabinets, countertops: [] };
  const objects = withTable ? [newRoomObject("tavoline-buke-180", uuid(), "Tavolina", 2600, { xMm: 1000, yMm: 1400 })!] : [];
  return { ...doc, countertops: generateCountertops(doc, uuid), objects };
}

const door: RoomDocument["openings"] = [{ id: "d", wallId: "wall-3", type: "door", offsetMm: 500, widthMm: 900, heightMm: 2100, sillHeightMm: 0, swing: "left", opensInward: true }];
const kitchen = () => layout([cabinet("base_drawer", 0), cabinet("base_double_door", 600), cabinet("base_single_door", 1400)], true);

describe("walk-in stops", () => {
  it("gives the five stops in order, all standing inside the room and outside the furniture", () => {
    const scene = buildStopScene(room(door), kitchen());
    const stops = computeStops(scene);
    expect(stops.map((s) => s.key)).toEqual([...STOP_KEYS]);
    for (const s of stops) {
      expect(isFree(s.eye, scene, 0)).toBe(true);
      expect(s.eyeHeightMm).toBe(1600);
      expect(s.fov).toBeGreaterThanOrEqual(50);
      expect(s.fov).toBeLessThanOrEqual(100);
    }
  });

  it("starts just inside the door", () => {
    const scene = buildStopScene(room(door), kitchen());
    const [{ point }] = scene.doors;
    const [first] = computeStops(scene);
    expect(Math.hypot(first.eye.x - point.x, first.eye.y - point.y)).toBeCloseTo(400, 0);
    expect(pointInPolygon(first.eye, scene.polygon)).toBe(true);
  });

  it("shows the fronts of an L-shaped kitchen in the overview", () => {
    const side = newCabinet("base_drawer", uuid(), "majtas", { xMm: 0, yMm: 1800, rotationDeg: 270 });
    const scene = buildStopScene(room(door), layout([cabinet("base_drawer", 600), cabinet("base_double_door", 1200), side]));
    const overview = computeStops(scene).at(-1)!;
    for (const c of scene.cabinets) expect((overview.eye.x - c.center.x) * c.front.x + (overview.eye.y - c.center.y) * c.front.y).toBeGreaterThan(0);
  });

  it("works in a room without a door, table or worktop", () => {
    const doc = layout([cabinet("base_single_door", 0)]);
    const stops = computeStops(buildStopScene(room(), { ...doc, countertops: [] }));
    expect(stops).toHaveLength(5);
    expect(stops.every((s) => Number.isFinite(s.eye.x) && Number.isFinite(s.look.y))).toBe(true);
  });

  it("walks around the inner corner of an L-shaped room instead of through it", () => {
    const scene: StopScene = {
      polygon: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 1500 }, { x: 1500, y: 1500 }, { x: 1500, y: 4000 }, { x: 0, y: 4000 }],
      doors: [],
      cabinets: [],
      countertops: [],
      tables: [],
    };
    const a = { x: 3500, y: 750 };
    const b = { x: 750, y: 3500 };
    expect(clearPath(a, b, scene)).toBe(false);
    const path = [a, ...routeBetween(a, b, scene), b];
    expect(path.length).toBeGreaterThan(2);
    for (let i = 1; i < path.length; i++) expect(clearPath(path[i - 1], path[i], scene)).toBe(true);
  });

  it("needs a wider lens the closer the camera is", () => {
    const scene = buildStopScene(room(), kitchen());
    const look = { x: 1000, y: 300 };
    const near = fovToFit({ x: 1000, y: 1500 }, 1600, look, 900, scene.cabinets);
    const far = fovToFit({ x: 1000, y: 2900 }, 1600, look, 900, scene.cabinets);
    expect(near).toBeGreaterThan(far);
  });

  it("picks the furnished kitchen", () => {
    const of = (roomType: string, cabinets: number) => ({ doc: { roomType }, layout: { cabinets: Array(cabinets).fill(0) } });
    const rooms = [of("bedroom", 2), of("kitchen", 0), of("kitchen", 1)];
    expect(pickRoom(rooms)).toBe(rooms[2]);
    expect(pickRoom([of("kitchen", 0)])).toBeNull();
  });
});
