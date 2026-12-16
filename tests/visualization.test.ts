import { beforeEach, describe, expect, it, vi } from "vitest";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { newCabinet } from "@/features/furniture/layout/ops";
import { boxCorners, cabinetBox, generateCached } from "@/features/furniture/layout/placement";
import type { PlacedCabinet } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG, findMaterial } from "@/features/furniture/materials/catalog";
import { boxProjectedUVs, COUNTERTOP_DEFAULT, finishFor, partFinish, surfaceOfCategory } from "@/features/furniture/visualization/finishes";
import { captureCanvas, screenshotFilename, screenshotPixelRatio, type CaptureTarget } from "@/features/furniture/visualization/screenshot";
import { useViewer } from "@/features/furniture/visualization/viewer-store";
import { ORTHO_DIRECTIONS, defaultViews, lampPositions, wallsFacingCamera, windowLights } from "@/features/furniture/visualization/views";
import { DEFAULT_BODY, buildWalkWorld, collides, findSpawn, isAllowed, isPassable, moveWalker, penetration } from "@/features/furniture/visualization/walk-collision";
import { NO_INPUT, look, MAX_PITCH, stepWalker, type WalkerState } from "@/features/furniture/visualization/walker";
import { rectangleWalls } from "@/features/rooms/calculations/walls";
import { DEFAULT_VIEW_DIRECTION, frameBox, roomBox } from "@/features/rooms/three/camera";
import { buildRoomModel, type RoomModel } from "@/features/rooms/three/room-model";
import type { Obstacle, Opening, RoomDocument } from "@/features/rooms/types";

// ---------------------------------------------------------------- fixtures
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

/** 4000 × 3000 mm rectangle (inner faces x 0–4000, y 0–3000); wall-1 runs along y = 0, its thickness at y < 0. */
function roomDoc(extra: Partial<RoomDocument> = {}): RoomDocument {
  let w = 0;
  return {
    id: ROOM,
    projectId: PROJECT,
    name: "Kitchen",
    roomType: "kitchen",
    ceilingHeightMm: 2600,
    walls: rectangleWalls(4000, 3000, 100, () => `wall-${++w}`),
    openings: [],
    obstacles: [],
    ...extra,
  };
}

function model(extra: Partial<RoomDocument> = {}): RoomModel {
  const r = buildRoomModel(roomDoc(extra));
  if (!r.ok) throw new Error("room fixture invalid");
  return r.model;
}

const opening = (o: Partial<Opening>): Opening => ({
  id: uuid(),
  wallId: "wall-1",
  type: "door",
  offsetMm: 1500,
  widthMm: 900,
  heightMm: 2100,
  sillHeightMm: 0,
  swing: "left",
  opensInward: false,
  ...o,
});

const layout = (cabinets: PlacedCabinet[] = []) => ({ projectId: PROJECT, roomId: ROOM, cabinets, countertops: [] });
const cabinet = (x: number, y: number, rotationDeg = 0, elevationMm = 0) => newCabinet("base_drawer", uuid(), `Cabinet ${seq}`, { xMm: x, yMm: y, rotationDeg, elevationMm });

const R = DEFAULT_BODY.radiusMm;
const walker = (x: number, y: number, yaw = 0): WalkerState => ({ position: { x, y }, velocity: { x: 0, y: 0 }, yaw, pitch: 0 });
const settings = { speedMmS: 1400, radiusMm: R };

/** Holds the input for `seconds` at 60 fps. */
function walk(state: WalkerState, input: Partial<typeof NO_INPUT>, seconds: number, world: ReturnType<typeof buildWalkWorld>) {
  let s = state;
  for (let i = 0; i < seconds * 60; i++) s = stepWalker(s, { ...NO_INPUT, ...input }, 1 / 60, world, settings);
  return s;
}

// Saved views live in localStorage; the test environment is Node, so provide a small in-memory one.
const storage = new Map<string, string>();
vi.stubGlobal("window", {
  localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v) },
});

beforeEach(() => {
  storage.clear();
  useViewer.setState({ roomId: null });
  useViewer.getState().load(ROOM);
});

// ---------------------------------------------------------------- modes and cameras
describe("visualization modes", () => {
  it("switches modes without touching the layout, its history or save state", () => {
    const c = cabinet(500, 0);
    useLayoutEditor.getState().load(roomDoc(), { cabinets: [{ cabinet: c, updatedAt: "2026-12-16T10:00:00Z" }], countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
    const before = useLayoutEditor.getState();
    const v = useViewer.getState();

    v.setMode("presentation");
    expect(useViewer.getState().mode).toBe("presentation");
    expect(useViewer.getState().walls).toBe("auto");
    useViewer.getState().setMode("walkthrough");
    expect(useViewer.getState().mode).toBe("walkthrough");
    useViewer.getState().exitWalkthrough();
    expect(useViewer.getState().mode).toBe("presentation");
    useViewer.getState().setMode("design");

    const after = useLayoutEditor.getState();
    expect(after.doc).toBe(before.doc);
    expect(after.past).toBe(before.past);
    expect(after.revision).toBe(before.revision);
    expect(after.selection).toBe(before.selection);
  });

  it("returns from the walkthrough to the mode it was entered from", () => {
    useViewer.getState().setMode("walkthrough");
    useViewer.getState().exitWalkthrough();
    expect(useViewer.getState().mode).toBe("design");
  });

  it("orthographic presets switch the projection; perspective clears them", () => {
    const v = useViewer.getState();
    v.setOrthoView("top");
    expect(useViewer.getState()).toMatchObject({ projection: "orthographic", orthoView: "top" });
    useViewer.getState().setProjection("perspective");
    expect(useViewer.getState()).toMatchObject({ projection: "perspective", orthoView: null });
  });

  it("frames front, side and top views on the room centre", () => {
    const box = roomBox(model());
    const front = frameBox(box, 45, 1000, 600, ORTHO_DIRECTIONS.front);
    const side = frameBox(box, 45, 1000, 600, ORTHO_DIRECTIONS.side);
    const top = frameBox(box, 45, 1000, 600, ORTHO_DIRECTIONS.top);
    expect(front.position[0]).toBeCloseTo(front.target[0]);
    expect(front.position[2]).toBeGreaterThan(front.target[2]);
    expect(side.position[2]).toBeCloseTo(side.target[2]);
    expect(side.position[0]).toBeGreaterThan(side.target[0]);
    expect(top.position[1]).toBeGreaterThan(top.target[1]);
    expect(top.position[0]).toBeCloseTo(top.target[0]);
  });

  it("reset view equals the default overview, and clamps the field of view", () => {
    const m = model();
    const overview = defaultViews(m)[0];
    const reset = frameBox(roomBox(m), 45, 1600, 900, DEFAULT_VIEW_DIRECTION);
    expect(overview.target).toEqual(reset.target);
    expect(overview.position).toEqual(reset.position);
    useViewer.getState().setFov(200);
    expect(useViewer.getState().fov).toBe(90);
  });

  it("creates eye-level corner views inside the room and saves user views per room", () => {
    const m = model();
    const views = defaultViews(m);
    expect(views.map((v) => v.name)).toEqual(["Overview", "Corner 1 (eye level)", "Corner 2 (eye level)", "Corner 3 (eye level)", "Corner 4 (eye level)"]);
    for (const v of views.slice(1)) {
      expect(v.position[1]).toBeCloseTo(1.6);
      expect(v.position[0]).toBeGreaterThan(0);
      expect(v.position[0]).toBeLessThan(4);
    }
    const saved = useViewer.getState().saveView("  Island view ", { position: [1, 2, 3], target: [0, 0, 0] });
    expect(saved?.name).toBe("Island view");
    // Reload of the same room restores it from storage.
    useViewer.setState({ roomId: null, savedViews: [] });
    useViewer.getState().load(ROOM);
    expect(useViewer.getState().savedViews.map((v) => v.name)).toEqual(["Island view"]);
    useViewer.getState().deleteView(saved!.id);
    expect(useViewer.getState().savedViews).toEqual([]);
  });

  it("hides only walls between an outside camera and the room", () => {
    const m = model();
    // Camera in front of wall-3 (y = 3000 side) and to the right (x > 4000).
    expect(wallsFacingCamera(m, { x: 6000, y: 5000 }).sort()).toEqual(["wall-2", "wall-3"]);
    expect(wallsFacingCamera(m, { x: 2000, y: 1500 })).toEqual([]);
  });
});

// ---------------------------------------------------------------- walkthrough
describe("walkthrough movement", () => {
  const world = buildWalkWorld(model(), layout());

  it("walks forward along the view direction with smooth acceleration", () => {
    const first = stepWalker(walker(2000, 1500, 0), { ...NO_INPUT, forward: true }, 1 / 60, world, settings);
    const moved = 1500 - first.position.y;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(settings.speedMmS / 60);
    const later = walk(walker(2000, 1500, 0), { forward: true }, 0.5, world);
    expect(later.position.x).toBeCloseTo(2000);
    expect(1500 - later.position.y).toBeGreaterThan(400);
  });

  it("strafes left/right, walks back, and stops smoothly after release", () => {
    const right = walk(walker(2000, 1500, 0), { right: true }, 0.3, world);
    expect(right.position.x).toBeGreaterThan(2100);
    const left = walk(walker(2000, 1500, 0), { left: true }, 0.3, world);
    expect(left.position.x).toBeLessThan(1900);
    const back = walk(walker(2000, 1500, 0), { back: true }, 0.3, world);
    expect(back.position.y).toBeGreaterThan(1600);
    const stopped = walk(walk(walker(2000, 1500, 0), { forward: true }, 0.3, world), {}, 1, world);
    expect(Math.hypot(stopped.velocity.x, stopped.velocity.y)).toBe(0);
  });

  it("turns with the mouse and limits looking up and down", () => {
    const s = look(walker(0, 0), 100, -10000);
    expect(s.yaw).toBeLessThan(0);
    expect(s.pitch).toBe(MAX_PITCH);
  });

  it("never leaves the room or passes the walls, in any direction", () => {
    for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 6) {
      const s = walk(walker(2000, 1500, yaw), { forward: true, fast: true }, 5, world);
      expect(isAllowed(world, s.position)).toBe(true);
      expect(s.position.x).toBeGreaterThanOrEqual(R - 1);
      expect(s.position.x).toBeLessThanOrEqual(4000 - R + 1);
      expect(s.position.y).toBeGreaterThanOrEqual(R - 1);
      expect(s.position.y).toBeLessThanOrEqual(3000 - R + 1);
    }
  });

  it("does not tunnel through a wall on a long frame", () => {
    const p = moveWalker(world, { x: 2000, y: 400 }, { x: 0, y: -5000 }, R);
    expect(p.y).toBeCloseTo(R, 0);
  });
});

describe("walkthrough collisions", () => {
  it("blocks cabinets with the walker radius and keeps a free spawn point", () => {
    const c = cabinet(1500, 1200);
    const world = buildWalkWorld(model(), layout([c]));
    const box = cabinetBox(c);
    expect(world.colliders.find((x) => x.id === `cabinet:${c.id}`)?.polygon).toEqual(boxCorners(box));
    // Walk south (plan +y) from above the cabinet into it.
    const s = walk(walker(1500 + box.widthMm / 2, 500, Math.PI), { forward: true }, 3, world);
    expect(s.position.y).toBeLessThanOrEqual(1200 - R + 1);
    expect(collides(world, s.position, R)).toBe(false);
    const spawn = findSpawn(world, R)!;
    expect(collides(world, spawn, R)).toBe(false);
  });

  it("slides along a wall instead of stopping when walking diagonally into it", () => {
    const world = buildWalkWorld(model(), layout());
    // Facing north-east (towards wall-1 at y = 0, moving +x).
    const s = walk(walker(1000, 600, -Math.PI / 4), { forward: true }, 2, world);
    expect(s.position.y).toBeCloseTo(R, 0);
    expect(s.position.x).toBeGreaterThan(1800);
  });

  it("settles in a corner without jitter", () => {
    const world = buildWalkWorld(model(), layout());
    const s = walk(walker(600, 600, Math.PI / 4), { forward: true }, 2, world);
    const t = walk(s, { forward: true }, 0.5, world);
    expect(s.position.x).toBeCloseTo(R, 0);
    expect(s.position.y).toBeCloseTo(R, 0);
    expect(Math.hypot(t.position.x - s.position.x, t.position.y - s.position.y)).toBeLessThan(0.5);
  });

  it("ignores objects low enough to step over and blocks tall obstacles", () => {
    const low: Obstacle = { id: uuid(), type: "column", label: null, wallId: null, xMm: 2000, yMm: 1500, widthMm: 400, depthMm: 400, heightMm: 40, zMm: 0, rotationDeg: 0 };
    const tall: Obstacle = { ...low, id: uuid(), heightMm: 2600 };
    const lowWorld = buildWalkWorld(model({ obstacles: [low] }), layout());
    const tallWorld = buildWalkWorld(model({ obstacles: [tall] }), layout());
    expect(lowWorld.colliders.some((c) => c.id.startsWith("obstacle:"))).toBe(false);
    expect(tallWorld.colliders.some((c) => c.id.startsWith("obstacle:"))).toBe(true);
  });

  it("pushes a circle out of a polygon by the shortest way", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(penetration({ x: 150, y: 50 }, 30, square)).toBeNull();
    expect(penetration({ x: 120, y: 50 }, 30, square)).toEqual({ x: 10, y: 0 });
    const inside = penetration({ x: 90, y: 50 }, 30, square)!;
    expect(inside.x).toBe(40);
    expect(Math.abs(inside.y)).toBe(0);
  });
});

describe("doorway navigation", () => {
  const door = opening({});
  const m = model({ openings: [door] });
  const world = buildWalkWorld(m, layout());
  const doorCentreX = 1500 + 450;

  it("walks through a door opening onto the landing but no further", () => {
    expect(isPassable(m.openings[0], DEFAULT_BODY)).toBe(true);
    expect(world.doorways).toHaveLength(1);
    const s = walk(walker(doorCentreX, 1500, 0), { forward: true }, 6, world);
    // Through the 100 mm wall and onto the landing outside (y < −100), stopped before leaving the doorway zone.
    expect(s.position.y).toBeLessThan(-100);
    expect(s.position.y).toBeGreaterThan(-100 - 900 - 1);
    expect(isAllowed(world, s.position)).toBe(true);
  });

  it("is blocked by the wall beside the door and by door frames", () => {
    const s = walk(walker(700, 1500, 0), { forward: true }, 4, world);
    expect(s.position.y).toBeCloseTo(R, 0);
    expect(world.colliders.some((c) => c.id.startsWith(`opening:${door.id}`))).toBe(true);
  });

  it("does not walk through windows or openings too low for the walker", () => {
    const win = model({ openings: [opening({ type: "window", sillHeightMm: 900, heightMm: 1200, swing: null })] });
    const winWorld = buildWalkWorld(win, layout());
    expect(winWorld.doorways).toHaveLength(0);
    expect(walk(walker(doorCentreX, 1500, 0), { forward: true }, 4, winWorld).position.y).toBeCloseTo(R, 0);
    const lowDoor = model({ openings: [opening({ heightMm: 1500, swing: "none" })] });
    expect(buildWalkWorld(lowDoor, layout()).doorways).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- materials
describe("materials and textures", () => {
  it("maps catalog materials to surface types without changing their colour or roughness", () => {
    const oak = findMaterial(PREVIEW_CATALOG, "preview:oak")!;
    const f = finishFor(oak, COUNTERTOP_DEFAULT);
    expect(f).toMatchObject({ surface: "wood", texture: "grain", color: oak.color, roughness: oak.roughness, metalness: 0 });
    expect(finishFor(findMaterial(PREVIEW_CATALOG, "preview:sage"), COUNTERTOP_DEFAULT).clearcoat).toBeGreaterThan(0);
    expect(finishFor(findMaterial(PREVIEW_CATALOG, "preview:hdf-white"), COUNTERTOP_DEFAULT).surface).toBe("mdf");
    expect(finishFor(null, COUNTERTOP_DEFAULT)).toMatchObject({ surface: "stone", color: COUNTERTOP_DEFAULT.color });
    expect(["glass", "metal", "ceramic", "worktop"].map(surfaceOfCategory)).toEqual(["glass", "metal", "ceramic", "stone"]);
    expect(surfaceOfCategory("unknown")).toBe("melamine");
  });

  it("renders hardware as metal and boards with their slot material", () => {
    const parts = generateCached(cabinet(0, 0).config);
    if (!parts.ok) throw new Error("cabinet invalid");
    const hardware = parts.cabinet.parts.find((p) => p.kind === "hardware");
    const board = parts.cabinet.parts.find((p) => p.kind !== "hardware" && p.materialSlot)!;
    if (hardware) expect(partFinish(hardware, null).surface).toBe("metal");
    expect(partFinish(board, findMaterial(PREVIEW_CATALOG, "preview:walnut")).color).toBe("#6b4a34");
  });

  it("a material change in the editor reaches the rendered finish", () => {
    const c = cabinet(500, 0);
    useLayoutEditor.getState().load(roomDoc(), { cabinets: [{ cabinet: c, updatedAt: "2026-12-16T10:00:00Z" }], countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
    useLayoutEditor.getState().setCabinetMaterial(c.id, "front", "preview:anthracite");
    const updated = useLayoutEditor.getState().doc!.cabinets[0];
    const result = generateCached(updated.config);
    if (!result.ok) throw new Error("cabinet invalid");
    // Drawer fronts have no material of their own, so they use the fronts material.
    const front = result.cabinet.parts.find((p) => p.materialSlot === "drawerFront")!;
    expect(partFinish(front, findMaterial(PREVIEW_CATALOG, front.materialId)).color).toBe("#3c4046");
  });

  it("keeps texture density constant when a part is resized (no stretching)", () => {
    // A face in the XY plane (normal +Z) of a 600 × 720 mm part, then the same face 1200 mm wide.
    const face = (w: number, h: number) => ({
      positions: [-w / 2000, -h / 2000, 0, w / 2000, -h / 2000, 0, w / 2000, h / 2000, 0],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
    });
    const span = (uv: Float32Array, i: 0 | 1) => Math.max(uv[i], uv[2 + i], uv[4 + i]) - Math.min(uv[i], uv[2 + i], uv[4 + i]);
    const small = boxProjectedUVs(face(600, 720).positions, face(600, 720).normals, 400, null);
    const wide = boxProjectedUVs(face(1200, 720).positions, face(1200, 720).normals, 400, null);
    expect(span(small, 0)).toBeCloseTo(600 / 400);
    expect(span(wide, 0)).toBeCloseTo(1200 / 400);
    expect(span(wide, 1)).toBeCloseTo(span(small, 1));
  });

  it("runs the texture's u axis (grain) along the part's grain axis", () => {
    const positions = [-0.3, -0.36, 0, 0.3, -0.36, 0, 0.3, 0.36, 0];
    const normals = [0, 0, 1, 0, 0, 1, 0, 0, 1];
    const vertical = boxProjectedUVs(positions, normals, 1000, "y");
    // u follows y: vertex 0 and 1 share y, so they share u.
    expect(vertical[0]).toBeCloseTo(vertical[2]);
    expect(vertical[4]).toBeCloseTo(0.36);
    const horizontal = boxProjectedUVs(positions, normals, 1000, "x");
    expect(horizontal[0]).toBeCloseTo(-0.3);
  });
});

// ---------------------------------------------------------------- lighting
describe("lighting placement", () => {
  it("places ceiling lamps inside the room below the ceiling and daylight outside windows", () => {
    const m = model({ openings: [opening({ type: "window", sillHeightMm: 900, heightMm: 1200, swing: null })] });
    const lamps = lampPositions(m);
    expect(lamps).toHaveLength(2);
    for (const l of lamps) {
      expect(l[1]).toBeCloseTo(2.52);
      expect(l[0]).toBeGreaterThan(0);
      expect(l[0]).toBeLessThan(4);
    }
    const [sun] = windowLights(m);
    // Window in wall-1 (y = 0): the light is outside (z < 0) and aims into the room.
    expect(sun.position[2]).toBeLessThan(0);
    expect(sun.target[2]).toBeGreaterThan(0);
  });

  it("clamps lighting values", () => {
    useViewer.getState().updateLighting({ exposure: 10, sun: -1 });
    expect(useViewer.getState().lighting).toMatchObject({ exposure: 3, sun: 0 });
  });
});

// ---------------------------------------------------------------- screenshots
describe("screenshots", () => {
  it("names the file after the project and room with a timestamp", () => {
    expect(screenshotFilename(["Küchen Umbau", "Main kitchen"], new Date(2026, 11, 16, 14, 5, 9))).toBe("kuchen-umbau_main-kitchen_2026-12-16_14-05-09.png");
    expect(screenshotFilename([], new Date(2026, 0, 2, 3, 4, 5))).toBe("furniflow_2026-01-02_03-04-05.png");
  });

  it("renders at a higher resolution, reads the frame, and restores the renderer", async () => {
    expect(screenshotPixelRatio(1280, 720, 1)).toBe(2);
    expect(screenshotPixelRatio(3000, 2000, 1)).toBe(1);
    const calls: string[] = [];
    let ratio = 1;
    const blob = new Blob(["png"], { type: "image/png" });
    const target: CaptureTarget = {
      canvas: { toBlob: (cb, type) => (calls.push(`toBlob:${type}:${ratio}`), cb(blob)) },
      size: { width: 1280, height: 720 },
      getPixelRatio: () => ratio,
      setPixelRatio: (r) => {
        ratio = r;
        calls.push(`ratio:${r}`);
      },
      setSize: () => calls.push("size"),
      render: () => calls.push(`render:${ratio}`),
    };
    await expect(captureCanvas(target)).resolves.toBe(blob);
    expect(calls).toEqual(["ratio:2", "size", "render:2", "toBlob:image/png:2", "ratio:1", "size"]);
  });

  it("rejects when the browser cannot create the image", async () => {
    const target: CaptureTarget = { canvas: { toBlob: (cb) => cb(null) }, size: { width: 10, height: 10 }, getPixelRatio: () => 1, setPixelRatio: vi.fn(), setSize: vi.fn(), render: vi.fn() };
    await expect(captureCanvas(target)).rejects.toThrow("could not create");
  });
});

// ---------------------------------------------------------------- synchronisation
describe("scene synchronisation", () => {
  it("rebuilds collisions from the current editor layout after a cabinet moves", () => {
    const c = cabinet(500, 0);
    useLayoutEditor.getState().load(roomDoc(), { cabinets: [{ cabinet: c, updatedAt: "2026-12-16T10:00:00Z" }], countertops: [], unplaced: [] }, true, PROJECT, PREVIEW_CATALOG);
    const m = model();
    const before = buildWalkWorld(m, useLayoutEditor.getState().doc);
    useLayoutEditor.getState().setCabinetPlacement(c.id, { xMm: 2000 });
    const after = buildWalkWorld(m, useLayoutEditor.getState().doc);
    const poly = (w: typeof before) => w.colliders.find((x) => x.id === `cabinet:${c.id}`)!.polygon;
    expect(poly(after)[0].x - poly(before)[0].x).toBe(1500);
    expect(poly(after)).toEqual(boxCorners(cabinetBox(useLayoutEditor.getState().doc!.cabinets[0])));
  });

  it("uses the room model's walls (2D room) for the walk boundary", () => {
    const m = model();
    const world = buildWalkWorld(m, layout());
    expect(world.room).toBe(m.polygon);
    expect(world.colliders.filter((c) => c.id.startsWith("wall:"))).toHaveLength(4);
  });
});
