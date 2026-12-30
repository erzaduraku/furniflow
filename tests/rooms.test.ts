import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------- module mocks
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);

import { createRoom, saveRoomLayout } from "@/features/rooms/actions/room-actions";
import {
  fitBounds,
  mmToPixels,
  pixelsToMm,
  screenToWorld,
  snapPoint,
  snapValue,
  visibleGridStep,
  worldToScreen,
  zoomAt,
} from "@/features/rooms/calculations/coordinates";
import { inwardNormal, orientation, pointInPolygon, polygonOf, signedArea, wallLength } from "@/features/rooms/calculations/geometry";
import { hitTest, nearestWall } from "@/features/rooms/calculations/hit-test";
import { attachToWall, detachFromWall, moveObstacleTo, obstacleFootprint } from "@/features/rooms/calculations/obstacles";
import { findFreeOffset, findOverlappingOpenings, openingFitsWall, openingPlacementError, openingsOverlap } from "@/features/rooms/calculations/openings";
import { newIssues, validateRoom } from "@/features/rooms/calculations/validation";
import {
  connectionGaps,
  isClosed,
  moveCorner,
  perimeterMm,
  rectangleSize,
  rectangleWalls,
  removeWall,
  resizeRectangle,
  setWallLength,
  splitWall,
  wallsFromPoints,
} from "@/features/rooms/calculations/walls";
import {
  deleteItems,
  deleteWall,
  duplicateItems,
  newObstacle,
  newOpening,
  setObstacleWall,
  splitRoomWall,
} from "@/features/rooms/editor/document-ops";
import { placeObstacle, placeOpening } from "@/features/rooms/editor/placement";
import { documentToSaveArgs, rowsToDocument, type ObstacleRow, type OpeningRow, type WallRow } from "@/features/rooms/persistence";
import { createRoomSchema, openingPropertiesSchema, wallPropertiesSchema } from "@/features/rooms/schemas/room-forms";
import { HISTORY_LIMIT, selectIsDirty, useRoomEditor } from "@/features/rooms/store/editor-store";
import type { Opening, RoomDocument } from "@/features/rooms/types";

// ---------------------------------------------------------------- fixtures
let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
const ROOM_ID = "11111111-1111-4111-8111-111111111111";
const PROJECT_ID = "22222222-2222-4222-8222-222222222222";

/** 4000 × 3000 rectangle, clockwise on screen. */
function room(overrides: Partial<RoomDocument> = {}): RoomDocument {
  return {
    id: ROOM_ID,
    projectId: PROJECT_ID,
    name: "Kitchen",
    roomType: "kitchen",
    ceilingHeightMm: 2600,
    walls: rectangleWalls(4000, 3000, 100, uuid),
    openings: [],
    obstacles: [],
    ...overrides,
  };
}

const door = (wallId: string, offsetMm: number, widthMm = 900): Opening => ({ ...newOpening("door", wallId, offsetMm, uuid()), widthMm });

const admin = { id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const client = { id: "c", email: "c@x.io", fullName: null, isActive: true, roles: ["client"] };

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
});

// ---------------------------------------------------------------- coordinates
describe("coordinate conversions", () => {
  const viewport = { scale: 0.1, x: 50, y: 20 };

  it("converts millimeters and pixels", () => {
    expect(mmToPixels(1000, 0.1)).toBe(100);
    expect(pixelsToMm(100, 0.1)).toBe(1000);
  });

  it("maps world to screen and back", () => {
    expect(worldToScreen({ x: 1000, y: 500 }, viewport)).toEqual({ x: 150, y: 70 });
    expect(screenToWorld({ x: 150, y: 70 }, viewport)).toEqual({ x: 1000, y: 500 });
    const p = { x: 1234, y: -567 };
    const back = screenToWorld(worldToScreen(p, viewport), viewport);
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
  });

  it("zooms around the anchor point", () => {
    const anchor = { x: 300, y: 200 };
    const before = screenToWorld(anchor, viewport);
    const zoomed = zoomAt(viewport, anchor, 2);
    expect(zoomed.scale).toBeCloseTo(0.2);
    const after = screenToWorld(anchor, zoomed);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("clamps zoom", () => {
    expect(zoomAt(viewport, { x: 0, y: 0 }, 1000).scale).toBe(2);
    expect(zoomAt(viewport, { x: 0, y: 0 }, 0.00001).scale).toBe(0.01);
  });

  it("fits bounds into the stage", () => {
    const vp = fitBounds({ minX: 0, minY: 0, maxX: 4000, maxY: 3000 }, { width: 800, height: 600 }, 0);
    expect(vp.scale).toBeCloseTo(0.2);
    expect(worldToScreen({ x: 2000, y: 1500 }, vp)).toEqual({ x: 400, y: 300 });
  });
});

describe("grid snapping", () => {
  it("snaps values and points to the grid", () => {
    expect(snapValue(1234, 50)).toBe(1250);
    expect(snapValue(1224, 50)).toBe(1200);
    expect(snapValue(-26, 50)).toBe(-50);
    expect(snapPoint({ x: 1234.4, y: 77 }, 100, true)).toEqual({ x: 1200, y: 100 });
  });

  it("rounds to whole millimeters when snapping is off", () => {
    expect(snapPoint({ x: 1234.4, y: 77.6 }, 100, false)).toEqual({ x: 1234, y: 78 });
  });

  it("coarsens the visible grid when zoomed out", () => {
    expect(visibleGridStep(50, 1)).toBe(50);
    expect(visibleGridStep(50, 0.05)).toBe(500);
    expect(visibleGridStep(10, 0.01)).toBe(1000);
  });
});

// ---------------------------------------------------------------- room dimensions and walls
describe("room dimensions", () => {
  it("creates a closed rectangle with real dimensions", () => {
    const walls = rectangleWalls(4000, 3000, 120, uuid);
    expect(walls).toHaveLength(4);
    expect(isClosed(walls)).toBe(true);
    expect(walls.map(wallLength)).toEqual([4000, 3000, 4000, 3000]);
    expect(walls.every((w) => w.thicknessMm === 120 && w.heightMm === null)).toBe(true);
    expect(signedArea(polygonOf(walls))).toBe(12_000_000);
    expect(perimeterMm(walls)).toBe(14_000);
  });

  it("detects and resizes rectangles", () => {
    const walls = rectangleWalls(4000, 3000, 100, uuid);
    expect(rectangleSize(walls)).toEqual({ widthMm: 4000, lengthMm: 3000, origin: { x: 0, y: 0 } });
    const resized = resizeRectangle(walls, 5000, 2500);
    expect(rectangleSize(resized)).toMatchObject({ widthMm: 5000, lengthMm: 2500 });
    expect(resized.map((w) => w.id)).toEqual(walls.map((w) => w.id));
    expect(isClosed(resized)).toBe(true);
  });

  it("does not treat a polygon as a rectangle", () => {
    const walls = wallsFromPoints([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 1000, y: 3000 }, { x: 0, y: 2000 }], 100, uuid);
    expect(rectangleSize(walls)).toBeNull();
    expect(isClosed(walls)).toBe(true);
  });
});

describe("wall calculations and connectivity", () => {
  const walls = rectangleWalls(4000, 3000, 100, uuid);

  it("moves a corner and keeps both connected walls attached", () => {
    const moved = moveCorner(walls, 1, { x: 4500, y: 0 });
    expect(moved[0].end).toEqual({ x: 4500, y: 0 });
    expect(moved[1].start).toEqual({ x: 4500, y: 0 });
    expect(connectionGaps(moved)).toEqual([]);
  });

  it("sets a wall length along its direction", () => {
    const longer = setWallLength(walls, 0, 4200);
    expect(wallLength(longer[0])).toBe(4200);
    expect(longer[1].start).toEqual({ x: 4200, y: 0 });
    expect(isClosed(longer)).toBe(true);
  });

  it("splits and removes walls without breaking the loop", () => {
    const split = splitWall(walls, 0, 1500, uuid());
    expect(split).toHaveLength(5);
    expect(split[0].end).toEqual({ x: 1500, y: 0 });
    expect(split[1].start).toEqual({ x: 1500, y: 0 });
    expect(isClosed(split)).toBe(true);
    const merged = removeWall(split, 1);
    expect(merged).toHaveLength(4);
    expect(isClosed(merged)).toBe(true);
    expect(removeWall(rectangleWalls(10, 10, 10, uuid).slice(0, 3), 0)).toHaveLength(3);
  });

  it("reports disconnected walls", () => {
    const broken = walls.map((w, i) => (i === 2 ? { ...w, start: { x: 3900, y: 3000 } } : w));
    expect(connectionGaps(broken)).toEqual([1]);
    expect(isClosed(broken)).toBe(false);
  });

  it("knows which side is inside the room", () => {
    const orient = orientation(walls);
    expect(orient).toBe(1);
    expect(inwardNormal(walls[0], orient)).toEqual({ x: -0, y: 1 });
    const reversed = wallsFromPoints([...polygonOf(walls)].reverse(), 100, uuid);
    expect(orientation(reversed)).toBe(-1);
    expect(inwardNormal(reversed[0], -1).y).toBeCloseTo(-1); // first wall runs along the bottom, room is above
  });

  it("finds points inside the polygon", () => {
    const poly = polygonOf(walls);
    expect(pointInPolygon({ x: 2000, y: 1500 }, poly)).toBe(true);
    expect(pointInPolygon({ x: 4000, y: 1500 }, poly)).toBe(true);
    expect(pointInPolygon({ x: 4100, y: 1500 }, poly)).toBe(false);
  });
});

// ---------------------------------------------------------------- openings
describe("opening placement and overlap", () => {
  const doc = room();
  const wall = doc.walls[0];

  it("checks that openings fit inside their wall", () => {
    expect(openingFitsWall({ offsetMm: 0, widthMm: 4000 }, wall)).toBe(true);
    expect(openingFitsWall({ offsetMm: 3200, widthMm: 900 }, wall)).toBe(false);
    expect(openingFitsWall({ offsetMm: -1, widthMm: 900 }, wall)).toBe(false);
  });

  it("detects overlapping openings on the same wall only", () => {
    const a = door(wall.id, 500);
    const b = door(wall.id, 1300);
    const c = door(wall.id, 1400);
    const other = door(doc.walls[1].id, 500);
    expect(openingsOverlap(a, b)).toBe(true);
    expect(openingsOverlap(a, c)).toBe(false); // touching edges are allowed
    expect(openingsOverlap(a, other)).toBe(false);
    expect(findOverlappingOpenings([a, b, c, other])).toHaveLength(2);
  });

  it("explains why an opening cannot be placed", () => {
    const existing = door(wall.id, 1000);
    expect(openingPlacementError(door(wall.id, 3500), wall, [])).toMatch(/[Nn]uk hyn/);
    expect(openingPlacementError(door(wall.id, 1500), wall, [existing])).toMatch(/Mbivendosen/);
    expect(openingPlacementError(door(wall.id, 2000), wall, [existing])).toBeNull();
    expect(openingPlacementError(door(wall.id, 0), undefined, [])).toMatch(/duhet të jetë në një mur/);
  });

  it("finds the closest free space on a wall", () => {
    const existing = door(wall.id, 1500, 1000);
    expect(findFreeOffset(wall, [existing], 900, 1800)).toBe(2500);
    expect(findFreeOffset(wall, [existing], 900, 1000)).toBe(600);
    expect(findFreeOffset(wall, [door(wall.id, 0, 4000)], 900, 0)).toBeNull();
  });

  it("places a door centred on the clicked wall, snapped", () => {
    const result = placeOpening(doc, "door", { x: 2010, y: 30 }, { snapMm: 50, wallToleranceMm: 150, id: uuid() });
    if ("error" in result) throw new Error(result.error);
    const placed = result.doc.openings[0];
    expect(placed).toMatchObject({ wallId: wall.id, type: "door", offsetMm: 1550, widthMm: 900 });
  });

  it("slides a new opening into free space and rejects clicks away from walls", () => {
    const busy = room();
    busy.openings = [door(busy.walls[0].id, 1500, 1000)];
    const result = placeOpening(busy, "window", { x: 2000, y: 0 }, { snapMm: 0, wallToleranceMm: 150 });
    if ("error" in result) throw new Error(result.error);
    expect(findOverlappingOpenings(result.doc.openings)).toHaveLength(0);
    expect(placeOpening(busy, "door", { x: 2000, y: 1500 }, { snapMm: 0, wallToleranceMm: 150 })).toEqual({ error: "Kliko mbi një mur për të vendosur një derë." });
  });
});

// ---------------------------------------------------------------- obstacles
describe("object positioning", () => {
  it("positions wall-mounted objects relative to their wall", () => {
    const doc = room();
    const radiator = { ...newObstacle("radiator", { x: 1000, y: 0 }), wallId: doc.walls[0].id, widthMm: 800, depthMm: 100 };
    const fp = obstacleFootprint(radiator, doc.walls, orientation(doc.walls));
    expect(fp.center).toEqual({ x: 1400, y: 50 });
    expect(fp.rotationDeg).toBe(0);
    const onRight = { ...radiator, wallId: doc.walls[1].id };
    const right = obstacleFootprint(onRight, doc.walls, 1);
    expect(right.center.x).toBeCloseTo(3950);
    expect(right.center.y).toBeCloseTo(1400);
    expect(right.rotationDeg).toBe(90);
  });

  it("converts between wall and floor coordinates without moving the object", () => {
    const doc = room();
    const ob = { ...newObstacle("pipe", { x: 300, y: 0 }), wallId: doc.walls[1].id };
    const floor = detachFromWall(ob, doc.walls, 1);
    expect(floor.wallId).toBeNull();
    expect(obstacleFootprint(floor, doc.walls, 1).center).toEqual(obstacleFootprint(ob, doc.walls, 1).center);
    const again = attachToWall(floor, doc.walls[1], doc.walls, 1);
    expect(again).toMatchObject({ wallId: doc.walls[1].id, xMm: 300, yMm: 0 });
  });

  it("slides wall objects along the wall and clamps them to it", () => {
    const doc = room();
    const ob = { ...newObstacle("socket", { x: 0, y: 0 }), wallId: doc.walls[0].id };
    expect(moveObstacleTo(ob, { x: 2000, y: 500 }, doc.walls, 1).xMm).toBe(1960);
    expect(moveObstacleTo(ob, { x: 9000, y: 0 }, doc.walls, 1).xMm).toBe(4000 - ob.widthMm);
    expect(moveObstacleTo({ ...ob, wallId: null }, { x: 12.4, y: 99.6 }, doc.walls, 1)).toMatchObject({ xMm: 12, yMm: 100 });
  });

  it("places elements by mounting type", () => {
    const doc = room();
    const options = { snapMm: 50, wallToleranceMm: 150 };
    const socket = placeObstacle(doc, "socket", { x: 2000, y: 250 }, options);
    if ("error" in socket) throw new Error(socket.error);
    expect(socket.doc.obstacles[0].wallId).toBe(doc.walls[0].id);
    expect(placeObstacle(doc, "socket", { x: 2000, y: 1500 }, options)).toMatchObject({ error: expect.stringMatching(/pranë një muri/) });
    const column = placeObstacle(doc, "column", { x: 2010, y: 1490 }, options);
    if ("error" in column) throw new Error(column.error);
    expect(column.doc.obstacles[0]).toMatchObject({ wallId: null, xMm: 2000, yMm: 1500 });
    expect(placeObstacle(doc, "column", { x: 5000, y: 1500 }, options)).toMatchObject({ error: expect.stringMatching(/brenda dhomës/) });
  });

  it("re-attaches obstacles to another wall through the document", () => {
    const doc = room();
    const ob = { ...newObstacle("radiator", { x: 100, y: 0 }), wallId: doc.walls[0].id };
    const next = setObstacleWall({ ...doc, obstacles: [ob] }, ob.id, doc.walls[2].id);
    expect(next.obstacles[0].wallId).toBe(doc.walls[2].id);
  });
});

// ---------------------------------------------------------------- validation
describe("room validation", () => {
  it("accepts a valid room", () => {
    const doc = room();
    doc.openings = [door(doc.walls[0].id, 500), { ...newOpening("window", doc.walls[1].id, 1000, uuid()) }];
    doc.obstacles = [newObstacle("column", { x: 2000, y: 1500 }, uuid()), { ...newObstacle("socket", { x: 100, y: 0 }, uuid()), wallId: doc.walls[2].id }];
    expect(validateRoom(doc)).toEqual([]);
  });

  it("rejects too few walls, short walls and disconnected walls", () => {
    expect(validateRoom(room({ walls: [] })).map((i) => i.key)).toContain("room:walls");
    const doc = room();
    const short = moveCorner(doc.walls, 1, { x: 20, y: 0 });
    expect(validateRoom({ ...doc, walls: short }).some((i) => i.key.endsWith(":length"))).toBe(true);
    const gap = doc.walls.map((w, i) => (i === 0 ? { ...w, end: { x: 3900, y: 0 } } : w));
    expect(validateRoom({ ...doc, walls: gap }).some((i) => i.key.endsWith(":gap"))).toBe(true);
  });

  it("rejects crossing walls", () => {
    const bowtie = wallsFromPoints([{ x: 0, y: 0 }, { x: 4000, y: 3000 }, { x: 4000, y: 0 }, { x: 0, y: 3000 }], 100, uuid);
    expect(validateRoom(room({ walls: bowtie })).some((i) => i.key.includes(":cross:"))).toBe(true);
  });

  it("rejects invalid dimensions", () => {
    expect(validateRoom(room({ ceilingHeightMm: 500 })).map((i) => i.key)).toContain("room:height");
    const doc = room();
    doc.walls = doc.walls.map((w, i) => (i === 0 ? { ...w, thicknessMm: 5 } : w));
    expect(validateRoom(doc).some((i) => i.key.endsWith(":thickness"))).toBe(true);
  });

  it("rejects openings outside their wall, overlapping or taller than the wall", () => {
    const doc = room();
    const wall = doc.walls[0];
    doc.openings = [door(wall.id, 3500), door(wall.id, 100), door(wall.id, 600)];
    const keys = validateRoom(doc).map((i) => i.key);
    expect(keys.some((k) => k.endsWith(":fit"))).toBe(true);
    expect(keys.some((k) => k.includes(":overlap:"))).toBe(true);
    const tall = room();
    tall.openings = [{ ...newOpening("window", tall.walls[0].id, 0, uuid()), sillHeightMm: 2000 }];
    expect(validateRoom(tall).some((i) => i.key.endsWith(":height"))).toBe(true);
  });

  it("rejects obstacles outside the room or unattached wall objects", () => {
    const doc = room();
    doc.obstacles = [newObstacle("column", { x: 3950, y: 1500 }, uuid()), newObstacle("radiator", { x: 1000, y: 1000 }, uuid())];
    const keys = validateRoom(doc).map((i) => i.key);
    expect(keys.some((k) => k.endsWith(":outside"))).toBe(true);
    expect(keys.some((k) => k.endsWith(":mount"))).toBe(true);
  });

  it("reports only newly introduced problems", () => {
    const valid = room();
    const broken = { ...valid, openings: [door(valid.walls[0].id, 3500)] };
    expect(newIssues(validateRoom(valid), validateRoom(broken))).toHaveLength(1);
    expect(newIssues(validateRoom(broken), validateRoom(broken))).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- document operations
describe("document operations", () => {
  it("moves openings to the wall part they sit on when splitting", () => {
    const doc = room();
    const a = door(doc.walls[0].id, 200);
    const b = door(doc.walls[0].id, 2500);
    const next = splitRoomWall({ ...doc, openings: [a, b] }, doc.walls[0].id, 2000, uuid);
    expect(next.walls).toHaveLength(5);
    expect(next.openings[0]).toMatchObject({ wallId: doc.walls[0].id, offsetMm: 200 });
    expect(next.openings[1]).toMatchObject({ wallId: next.walls[1].id, offsetMm: 500 });
    expect(validateRoom(next)).toEqual([]);
  });

  it("deletes a wall with its openings and keeps its objects on the floor", () => {
    const start = room();
    const base = splitRoomWall(start, start.walls[0].id, 2000, uuid);
    const wallId = base.walls[1].id;
    const doc = { ...base, openings: [door(wallId, 100)], obstacles: [{ ...newObstacle("socket", { x: 100, y: 0 }, uuid()), wallId }] };
    const next = deleteWall(doc, wallId);
    expect(next.walls).toHaveLength(4);
    expect(next.openings).toHaveLength(0);
    expect(next.obstacles[0].wallId).toBeNull();
    const triangle = room({ walls: wallsFromPoints([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 0, y: 3000 }], 100, uuid) });
    expect(deleteWall(triangle, triangle.walls[0].id)).toBe(triangle);
  });

  it("duplicates openings into free space and shifts obstacles", () => {
    const doc = room();
    const d = door(doc.walls[0].id, 500);
    const column = newObstacle("column", { x: 1000, y: 1000 }, uuid());
    const result = duplicateItems({ ...doc, openings: [d], obstacles: [column] }, [{ kind: "opening", id: d.id }, { kind: "obstacle", id: column.id }], uuid);
    expect(result.doc.openings).toHaveLength(2);
    expect(findOverlappingOpenings(result.doc.openings)).toHaveLength(0);
    expect(result.doc.obstacles[1]).toMatchObject({ xMm: 1200, yMm: 1200 });
    expect(result.selection).toHaveLength(2);
  });

  it("deletes selected items", () => {
    const doc = room();
    const d = door(doc.walls[0].id, 500);
    const next = deleteItems({ ...doc, openings: [d] }, [{ kind: "opening", id: d.id }]);
    expect(next.openings).toHaveLength(0);
    expect(deleteItems(doc, [])).toBe(doc);
  });

  it("hit-tests corners, openings, obstacles and walls in millimeters", () => {
    const doc = room();
    const d = door(doc.walls[0].id, 1000);
    const column = newObstacle("column", { x: 2000, y: 1500 }, uuid());
    const withItems = { ...doc, openings: [d], obstacles: [column] };
    expect(hitTest(withItems, { x: 5, y: 5 }, 20)).toEqual({ kind: "corner", id: doc.walls[0].id });
    expect(hitTest(withItems, { x: 1400, y: -50 }, 20)).toEqual({ kind: "opening", id: d.id });
    expect(hitTest(withItems, { x: 2000, y: 1500 }, 20)).toEqual({ kind: "obstacle", id: column.id });
    expect(hitTest(withItems, { x: 3000, y: -50 }, 20)).toEqual({ kind: "wall", id: doc.walls[0].id });
    expect(hitTest(withItems, { x: 1000, y: 1000 }, 20)).toBeNull();
    expect(nearestWall(doc.walls, { x: 3950, y: 1000 }, 100)?.index).toBe(1);
  });
});

// ---------------------------------------------------------------- store: undo / redo
describe("editor store history", () => {
  const store = () => useRoomEditor.getState();
  const rename = (name: string) => (d: RoomDocument) => ({ ...d, name });

  beforeEach(() => store().load(room(), "2026-12-16T10:00:00Z", true));

  it("undoes and redoes edits", () => {
    expect(store().apply(rename("A"))).toBe(true);
    expect(store().apply(rename("B"))).toBe(true);
    expect(store().doc?.name).toBe("B");
    store().undo();
    expect(store().doc?.name).toBe("A");
    store().undo();
    expect(store().doc?.name).toBe("Kitchen");
    store().redo();
    expect(store().doc?.name).toBe("A");
    store().apply(rename("C"));
    expect(store().future).toHaveLength(0);
  });

  it("skips unchanged edits and respects read-only mode", () => {
    expect(store().apply((d) => d)).toBe(false);
    expect(store().past).toHaveLength(0);
    store().load(room(), "t", false);
    expect(store().apply(rename("X"))).toBe(false);
  });

  it("caps the history", () => {
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) store().apply(rename(`n${i}`));
    expect(store().past).toHaveLength(HISTORY_LIMIT);
  });

  it("records a drag as one step and rolls back invalid drags", () => {
    const wallId = store().doc!.walls[1].id;
    store().beginInteraction();
    store().updateInteraction((base) => ({ ...base, walls: moveCorner(base.walls, 1, { x: 4100, y: 0 }) }));
    store().updateInteraction((base) => ({ ...base, walls: moveCorner(base.walls, 1, { x: 4200, y: 0 }) }));
    store().endInteraction();
    expect(store().past).toHaveLength(1);
    expect(store().doc?.walls[1].start).toEqual({ x: 4200, y: 0 });
    store().undo();
    expect(store().doc?.walls[1].start).toEqual({ x: 4000, y: 0 });

    store().beginInteraction();
    store().updateInteraction((base) => ({ ...base, walls: moveCorner(base.walls, 1, { x: 0, y: 3000 }) }));
    store().endInteraction();
    expect(store().doc?.walls.find((w) => w.id === wallId)?.start).toEqual({ x: 4000, y: 0 });
    expect(store().notice).toBeTruthy();
  });

  it("rejects edits that introduce invalid geometry", () => {
    const wallId = store().doc!.walls[0].id;
    const ok = store().apply((d) => ({ ...d, openings: [door(wallId, 3800)] }), { reject: "new-issues" });
    expect(ok).toBe(false);
    expect(store().doc?.openings).toHaveLength(0);
    expect(store().notice).toMatch(/[Nn]uk hyn/);
  });

  it("tracks dirty state against the saved revision", () => {
    expect(selectIsDirty(store())).toBe(false);
    store().apply(rename("A"));
    expect(selectIsDirty(store())).toBe(true);
    store().markSaved(store().revision, "2026-12-16T10:01:00Z");
    expect(selectIsDirty(store())).toBe(false);
    expect(store().baseUpdatedAt).toBe("2026-12-16T10:01:00Z");
  });
});

// ---------------------------------------------------------------- forms
describe("room forms", () => {
  it("validates numeric room creation input", () => {
    const valid = { name: "Kitchen", roomType: "kitchen", shape: "rectangle", widthMm: 4000, lengthMm: 3000, ceilingHeightMm: 2600, wallThicknessMm: 100 };
    expect(createRoomSchema.safeParse(valid).success).toBe(true);
    const bad = createRoomSchema.safeParse({ ...valid, widthMm: Number.NaN, ceilingHeightMm: 99.5 });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["widthMm", "ceilingHeightMm"]));
  });

  it("treats an empty optional wall height as the room height", () => {
    const parsed = wallPropertiesSchema.parse({ name: "", lengthMm: 4000, thicknessMm: 100, heightMm: Number.NaN, startX: 0, startY: 0, endX: 4000, endY: 0 });
    expect(parsed).toMatchObject({ name: null, heightMm: null });
  });

  it("rejects negative opening offsets", () => {
    const base = { wallId: ROOM_ID, widthMm: 900, heightMm: 2100, offsetMm: -1, sillHeightMm: 0, doorKind: "single", hinge: "left", opens: "inward" };
    expect(openingPropertiesSchema.safeParse(base).success).toBe(false);
  });
});

// ---------------------------------------------------------------- persistence
describe("persistence mapping", () => {
  it("round-trips a document through database rows", () => {
    const doc = room();
    doc.walls[0] = { ...doc.walls[0], name: "Window wall", heightMm: 2500 };
    doc.openings = [{ ...door(doc.walls[0].id, 500), swing: "right", opensInward: false }];
    doc.obstacles = [{ ...newObstacle("radiator", { x: 100, y: 0 }, uuid()), wallId: doc.walls[1].id, label: "Main" }];
    const args = documentToSaveArgs(doc, "2026-12-16T10:00:00Z");
    expect(args.p_walls.map((w) => w.sequence)).toEqual([0, 1, 2, 3]);
    expect(args.p_openings[0].properties).toEqual({ opens: "outward" });

    const walls: WallRow[] = [...args.p_walls].reverse();
    const openings: OpeningRow[] = args.p_openings;
    const obstacles: ObstacleRow[] = args.p_obstacles;
    const roomRow = { id: doc.id, project_id: doc.projectId, name: doc.name, room_type: doc.roomType, ceiling_height_mm: doc.ceilingHeightMm, updated_at: "t" };
    expect(rowsToDocument(roomRow, walls, openings, obstacles)).toEqual(doc);
  });
});

// ---------------------------------------------------------------- server actions (Supabase mocked)
describe("room server actions", () => {
  function useRpc(result: { data: unknown; error: unknown }) {
    const rpc = vi.fn(async () => result);
    supabaseServer.createClient.mockResolvedValue({ rpc });
    return rpc;
  }

  it("saves a valid layout in one RPC call", async () => {
    const rpc = useRpc({ data: "2026-12-16T10:05:00Z", error: null });
    const doc = room();
    const result = await saveRoomLayout({ expectedUpdatedAt: "2026-12-16T10:00:00Z", doc });
    expect(result).toEqual({ updatedAt: "2026-12-16T10:05:00Z" });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("save_room_layout", expect.objectContaining({ p_room_id: ROOM_ID, p_expected_updated_at: "2026-12-16T10:00:00Z" }));
  });

  it("rejects invalid geometry before reaching the database", async () => {
    const rpc = useRpc({ data: null, error: null });
    const doc = room();
    doc.openings = [door(doc.walls[0].id, 3500)];
    const result = await saveRoomLayout({ expectedUpdatedAt: "t", doc });
    expect(result).toMatchObject({ error: expect.stringMatching(/[Nn]uk hyn/) });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports concurrent changes as a conflict", async () => {
    useRpc({ data: null, error: { code: "40001", message: "changed" } });
    expect(await saveRoomLayout({ expectedUpdatedAt: "t", doc: room() })).toMatchObject({ conflict: true });
  });

  it("refuses clients and malformed input", async () => {
    session.getCurrentUser.mockResolvedValue(client);
    const rpc = useRpc({ data: null, error: null });
    expect(await saveRoomLayout({ expectedUpdatedAt: "t", doc: room() })).toHaveProperty("error");
    session.getCurrentUser.mockResolvedValue(admin);
    expect(await saveRoomLayout({ doc: { ...room(), walls: [{ id: "x" }] } })).toHaveProperty("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates a rectangular room with its walls and opens the kitchen steps", async () => {
    const rpc = useRpc({ data: ROOM_ID, error: null });
    const input = { name: "Kitchen", roomType: "kitchen", shape: "rectangle", widthMm: 4000, lengthMm: 3000, ceilingHeightMm: 2600, wallThicknessMm: 120 };
    await expect(createRoom(PROJECT_ID, input)).rejects.toThrow(`redirect:/projects/${PROJECT_ID}/kitchen/${ROOM_ID}/dhoma`);
    const call = rpc.mock.calls[0] as unknown as [string, { p_walls: { thickness_mm: number }[] }];
    expect(call[0]).toBe("create_room");
    expect(call[1].p_walls).toHaveLength(4);
    expect(call[1].p_walls.every((w) => w.thickness_mm === 120)).toBe(true);
  });

  it("returns field errors for invalid room input", async () => {
    const rpc = useRpc({ data: ROOM_ID, error: null });
    const result = await createRoom(PROJECT_ID, { name: "", roomType: "kitchen", shape: "rectangle", widthMm: 0, lengthMm: 3000, ceilingHeightMm: 2600, wallThicknessMm: 100 });
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(expect.arrayContaining(["name", "widthMm"]));
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(["hallway", "kitchen"])("opens a new custom polygon %s in drawing mode", async (roomType) => {
    useRpc({ data: ROOM_ID, error: null });
    const input = { name: "Hall", roomType, shape: "polygon", widthMm: 4000, lengthMm: 3000, ceilingHeightMm: 2600, wallThicknessMm: 100 };
    await expect(createRoom(PROJECT_ID, input)).rejects.toThrow("?draw=1");
  });

  it("keeps saved updates scoped by id (no duplicates on repeated saves)", () => {
    const doc = room();
    const first = documentToSaveArgs(doc, "t1");
    const second = documentToSaveArgs(doc, "t2");
    expect(second.p_walls.map((w) => w.id)).toEqual(first.p_walls.map((w) => w.id));
  });
});
