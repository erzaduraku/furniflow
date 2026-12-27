import { Vector3 } from "three";
import { beforeEach, describe, expect, it } from "vitest";

import { signedArea } from "@/features/rooms/calculations/geometry";
import { rectangleWalls, wallsFromPoints } from "@/features/rooms/calculations/walls";
import { resizeRectangleRoom, updateOpening, updateWall } from "@/features/rooms/editor/document-ops";
import { documentToSaveArgs, rowsToDocument } from "@/features/rooms/persistence";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { frameBox, roomBox } from "@/features/rooms/three/camera";
import { roomDimensions } from "@/features/rooms/three/dimensions";
import { meshBounds, type MeshData } from "@/features/rooms/three/mesh";
import { doorParts, windowParts, type OpeningPart } from "@/features/rooms/three/opening-parts";
import { buildRoomModel, type RoomModel } from "@/features/rooms/three/room-model";
import { mmToWorld, planRotationToWorldY, planToWorld, worldToMm, worldToPlan } from "@/features/rooms/three/units";
import type { Obstacle, Opening, RoomDocument } from "@/features/rooms/types";

// ---------------------------------------------------------------- fixtures
let seq = 0;
const ids = () => `id-${++seq}`;

function room(overrides: Partial<RoomDocument> = {}): RoomDocument {
  seq = 0;
  return {
    id: "room-1",
    projectId: "project-1",
    name: "Kitchen",
    roomType: "kitchen",
    ceilingHeightMm: 2600,
    walls: rectangleWalls(4000, 3000, 100, ids), // id-1 … id-4, clockwise on screen
    openings: [],
    obstacles: [],
    ...overrides,
  };
}

const door = (patch: Partial<Opening> = {}): Opening => ({
  id: "door-1",
  wallId: "id-1",
  type: "door",
  offsetMm: 500,
  widthMm: 900,
  heightMm: 2100,
  sillHeightMm: 0,
  swing: "left",
  opensInward: true,
  ...patch,
});

const windowOpening = (patch: Partial<Opening> = {}): Opening => ({
  id: "window-1",
  wallId: "id-1",
  type: "window",
  offsetMm: 2000,
  widthMm: 1200,
  heightMm: 1200,
  sillHeightMm: 900,
  swing: null,
  opensInward: true,
  ...patch,
});

const obstacle = (patch: Partial<Obstacle> = {}): Obstacle => ({
  id: "ob-1",
  type: "radiator",
  label: null,
  wallId: "id-2",
  xMm: 100,
  yMm: 0,
  zMm: 150,
  widthMm: 800,
  depthMm: 100,
  heightMm: 600,
  rotationDeg: 0,
  ...patch,
});

function model(doc: RoomDocument): RoomModel {
  const result = buildRoomModel(doc);
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join("; "));
  return result.model;
}

type Triangle = { a: number[]; b: number[]; c: number[]; normal: number[] };
function triangles(mesh: MeshData): Triangle[] {
  const out: Triangle[] = [];
  for (let i = 0; i < mesh.positions.length; i += 9) {
    const p = mesh.positions;
    out.push({ a: [p[i], p[i + 1], p[i + 2]], b: [p[i + 3], p[i + 4], p[i + 5]], c: [p[i + 6], p[i + 7], p[i + 8]], normal: mesh.normals.slice(i, i + 3) });
  }
  return out;
}

/** True when a face of the mesh with the given normal covers point (u, v) on that face's plane. */
function covers(mesh: MeshData, normal: [number, number, number], pick: (p: number[]) => [number, number], at: [number, number]) {
  const inTri = (p: [number, number], a: [number, number], b: [number, number], c: [number, number]) => {
    const s = (p1: [number, number], p2: [number, number], p3: [number, number]) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
    const d1 = s(p, a, b);
    const d2 = s(p, b, c);
    const d3 = s(p, c, a);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  return triangles(mesh).some(
    (t) => t.normal.every((v, i) => Math.abs(v - normal[i]) < 1e-9) && inTri(at, pick(t.a), pick(t.b), pick(t.c)),
  );
}

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
const area = (mesh: MeshData) =>
  triangles(mesh).reduce((sum, t) => {
    const u = new Vector3(t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]);
    const v = new Vector3(t.c[0] - t.a[0], t.c[1] - t.a[1], t.c[2] - t.a[2]);
    return sum + u.cross(v).length() / 2;
  }, 0);

// ---------------------------------------------------------------- units
describe("millimeter to world conversion", () => {
  it("uses 1000 mm = 1 world unit in both directions", () => {
    expect(mmToWorld(1000)).toBe(1);
    expect(mmToWorld(2600)).toBe(2.6);
    expect(worldToMm(0.9)).toBe(900);
  });

  it("maps the plan onto the floor without mirroring (x → X, y → Z, height → Y)", () => {
    expect(planToWorld({ x: 4000, y: 3000 }, 2600)).toEqual([4, 2.6, 3]);
    expect(worldToPlan([4, 2.6, 3])).toEqual({ point: { x: 4000, y: 3000 }, heightMm: 2600 });
  });

  it("turns a clockwise plan rotation into the matching world Y rotation", () => {
    // 90° clockwise on the plan points along +y, which is world +Z.
    const v = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), planRotationToWorldY(90));
    close(v.toArray(), [0, 0, 1]);
  });
});

// ---------------------------------------------------------------- walls
describe("wall geometry", () => {
  it("positions and orients each wall from its start and end points", () => {
    const m = model(room());
    const [top, right] = m.walls;
    expect(top.rotationY).toBeCloseTo(0);
    expect(right.rotationY).toBeCloseTo(-Math.PI / 2);
    expect(top.lengthMm).toBe(4000);
    expect(right.lengthMm).toBe(3000);
    // Thickness extends outwards (negative y for the top wall), height = ceiling.
    const b = meshBounds(top.mesh)!;
    close(b.min, [-0.1, 0, -0.1]);
    close(b.max, [4.1, 2.6, 0]);
  });

  it("uses the wall's own height and thickness", () => {
    const doc = room();
    const m = model(updateWall(doc, "id-2", { heightMm: 2400, thicknessMm: 250 }));
    const b = meshBounds(m.walls[1].mesh)!;
    expect(b.max[1]).toBeCloseTo(2.4);
    expect(b.max[0]).toBeCloseTo(4.25);
    expect(m.walls[1].heightMm).toBe(2400);
    expect(m.walls[0].heightMm).toBe(2600);
  });

  it("builds a closed prism without hidden faces for a wall with no openings", () => {
    const m = model(room());
    // top (2 triangles) + 4 sides (8); the bottom face rests on the floor and is left out.
    expect(triangles(m.walls[0].mesh)).toHaveLength(10);
  });

  it("joins neighbouring walls with mitred corners (no gaps, no overlap)", () => {
    const m = model(room());
    m.walls.forEach((w, i) => {
      const next = m.walls[(i + 1) % m.walls.length];
      expect(w.outline[1]).toEqual(next.outline[0]); // inner corner
      close([w.outline[2].x, w.outline[2].y], [next.outline[3].x, next.outline[3].y]); // outer corner
    });
  });

  it("supports irregular polygon rooms", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 5000, y: 0 },
      { x: 5000, y: 2000 },
      { x: 3000, y: 2000 },
      { x: 3000, y: 4000 },
      { x: 0, y: 4000 },
    ];
    const m = model(room({ walls: wallsFromPoints(points, 120, ids) }));
    expect(m.walls).toHaveLength(6);
    expect(m.walls[3].rotationY).toBeCloseTo(planRotationToWorldY(90));
    // The reflex corner (5000,2000)→(3000,2000)→(3000,4000) still shares its outer mitre point.
    close([m.walls[2].outline[2].x, m.walls[2].outline[2].y], [m.walls[3].outline[3].x, m.walls[3].outline[3].y]);
  });
});

// ---------------------------------------------------------------- openings
describe("openings in walls", () => {
  it("cuts a real hole for a door (no wall face inside the opening)", () => {
    const m = model(room({ openings: [door()] }));
    const wall = m.walls[0];
    expect(wall.slices).toHaveLength(3);
    expect(wall.slices[1].ranges).toEqual([[2100, 2600]]);
    const innerFace = (p: number[]): [number, number] => [p[0], p[1]];
    // Inner face of the top wall faces into the room (+Z).
    expect(covers(wall.mesh, [0, 0, 1], innerFace, [0.95, 1.0])).toBe(false); // inside the door
    expect(covers(wall.mesh, [0, 0, 1], innerFace, [0.95, 2.3])).toBe(true); // above the door
    expect(covers(wall.mesh, [0, 0, 1], innerFace, [2.5, 1.0])).toBe(true); // solid wall
  });

  it("draws jambs only where the opening is (faces between solid slices are omitted)", () => {
    const m = model(room({ openings: [door()] }));
    const onJamb = triangles(m.walls[0].mesh).filter((t) => [t.a, t.b, t.c].every((p) => Math.abs(p[0] - 0.5) < 1e-9));
    expect(onJamb.length).toBeGreaterThan(0);
    for (const t of onJamb) {
      expect(Math.max(t.a[1], t.b[1], t.c[1])).toBeLessThanOrEqual(2.1 + 1e-9);
      expect(t.normal).toEqual([1, 0, 0]);
    }
  });

  it("keeps the wall below a window sill and above its head", () => {
    const m = model(room({ openings: [windowOpening()] }));
    expect(m.walls[0].slices[1].ranges).toEqual([
      [0, 900],
      [2100, 2600],
    ]);
    const face = (p: number[]): [number, number] => [p[0], p[1]];
    expect(covers(m.walls[0].mesh, [0, 0, 1], face, [2.6, 1.5])).toBe(false);
    expect(covers(m.walls[0].mesh, [0, 0, 1], face, [2.6, 0.5])).toBe(true);
  });

  it("places an opening at its wall offset, sill height and wall centre line", () => {
    const m = model(room({ openings: [door(), windowOpening({ wallId: "id-2", offsetMm: 1000 })] }));
    close(m.openings[0].center, [0.95, 1.05, -0.05]);
    // Right wall runs down from (4000, 0); its outside is +x.
    close(m.openings[1].center, [4.05, 1.5, 1.6]);
    expect(m.openings[1].rotationY).toBeCloseTo(-Math.PI / 2);
  });

  it("gives doors and windows their exact outer width and height", () => {
    const extent = (parts: OpeningPart[], axis: 0 | 1) => [
      Math.min(...parts.map((p) => p.position[axis] - p.size[axis] / 2)),
      Math.max(...parts.map((p) => p.position[axis] + p.size[axis] / 2)),
    ];
    const m = model(room({ openings: [door({ swing: "none" }), windowOpening()] }));
    const d = doorParts(m.openings[0]);
    close(extent(d, 0), [-0.45, 0.45]);
    close(extent(d, 1), [-1.05, 1.05]);
    const w = windowParts(m.openings[1]);
    close(extent(w, 0), [-0.6, 0.6]);
    close(extent(w, 1), [-0.6, 0.6]);
    expect(w.find((p) => p.material === "glass")!.size.slice(0, 2).map((v) => Math.round(v * 1000))).toEqual([1080, 1080]);
  });

  it("swings the door leaf to the side it opens to", () => {
    const leafZ = (o: Partial<Opening>) => {
      const m = model(room({ openings: [door(o)] }));
      return doorParts(m.openings[0]).find((p) => p.material === "doorLeaf")!.position;
    };
    // Top wall: the room is +Z. Inward leaves are inside the room, outward ones outside.
    expect(leafZ({ opensInward: true })[2]).toBeGreaterThan(0);
    expect(leafZ({ opensInward: false })[2]).toBeLessThan(0);
    // Left hinge = wall start side (local -X), right hinge = wall end side.
    expect(leafZ({ swing: "left" })[0]).toBeLessThan(0);
    expect(leafZ({ swing: "right" })[0]).toBeGreaterThan(0);
  });

  it("skips and reports an opening that does not fit instead of cutting a wrong hole", () => {
    const result = buildRoomModel(room({ openings: [door({ offsetMm: 3500 })] }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.model.openings).toHaveLength(0);
    expect(result.model.walls[0].slices).toHaveLength(1);
    expect(result.model.warnings.some((w) => w.key === "opening:door-1:fit")).toBe(true);
  });
});

// ---------------------------------------------------------------- floor and ceiling
describe("floor and ceiling", () => {
  it("covers exactly the room polygon, facing up (floor) and down (ceiling)", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 5000, y: 0 },
      { x: 5000, y: 2000 },
      { x: 3000, y: 2000 },
      { x: 3000, y: 4000 },
      { x: 0, y: 4000 },
    ];
    const m = model(room({ walls: wallsFromPoints(points, 100, ids) }));
    expect(area(m.floor)).toBeCloseTo(Math.abs(signedArea(points)) / 1e6, 6);
    expect(area(m.ceiling)).toBeCloseTo(area(m.floor), 6);
    expect(triangles(m.floor).every((t) => t.normal[1] === 1 && t.a[1] === 0)).toBe(true);
    expect(triangles(m.ceiling).every((t) => t.normal[1] === -1 && t.a[1] === 2.6)).toBe(true);
    // The floor is not covered where the L-shape is cut out.
    expect(covers(m.floor, [0, 1, 0], (p) => [p[0], p[2]], [4, 3])).toBe(false);
    expect(covers(m.floor, [0, 1, 0], (p) => [p[0], p[2]], [1, 3])).toBe(true);
  });
});

// ---------------------------------------------------------------- obstacles
describe("obstacle placement", () => {
  it("places wall-mounted objects against their wall, following its orientation", () => {
    const m = model(room({ obstacles: [obstacle()] }));
    const r = m.obstacles[0];
    // Right wall (x = 4000) runs along +y; 100 mm from its start, the radiator's centre is 500 mm along it.
    close(r.center, [3.95, 0.45, 0.5]);
    close(r.size, [0.8, 0.6, 0.1]);
    expect(r.rotationY).toBeCloseTo(-Math.PI / 2);
    expect(r.wallLabel).toBe("Muri D");
  });

  it("places floor objects at their room coordinates and rotation", () => {
    const m = model(room({ obstacles: [obstacle({ id: "col", type: "column", wallId: null, xMm: 2000, yMm: 1500, zMm: 0, widthMm: 300, depthMm: 300, heightMm: 2600, rotationDeg: 45 })] }));
    const c = m.obstacles[0];
    close(c.center, [2, 1.3, 1.5]);
    expect(c.rotationY).toBeCloseTo(planRotationToWorldY(45));
    expect(c.shape).toBe("box");
  });

  it("does not invent dimensions: objects with missing sizes are skipped with a warning", () => {
    const m = model(room({ obstacles: [obstacle({ widthMm: 0 })] }));
    expect(m.obstacles).toHaveLength(0);
    expect(m.warnings.map((w) => w.key)).toContain("obstacle:ob-1:size");
  });
});

// ---------------------------------------------------------------- errors
describe("invalid rooms are not generated", () => {
  it("reports missing data", () => {
    const result = buildRoomModel(null);
    expect(result.ok).toBe(false);
  });

  it("rejects open outlines and crossing walls", () => {
    const doc = room();
    const open = { ...doc, walls: doc.walls.map((w, i) => (i === 1 ? { ...w, start: { x: 4100, y: 0 } } : w)) };
    const r1 = buildRoomModel(open);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.errors.some((e) => e.key.endsWith(":gap"))).toBe(true);

    const bowTie = wallsFromPoints([{ x: 0, y: 0 }, { x: 4000, y: 3000 }, { x: 4000, y: 0 }, { x: 0, y: 3000 }], 100, ids);
    expect(buildRoomModel(room({ walls: bowTie })).ok).toBe(false);
  });

  it("rejects invalid wall dimensions", () => {
    const doc = room();
    expect(buildRoomModel(updateWall(doc, "id-1", { thicknessMm: 0 })).ok).toBe(false);
  });
});

// ---------------------------------------------------------------- camera and dimensions
describe("camera framing and dimensions", () => {
  it("frames the whole room from any size", () => {
    for (const [w, l] of [[2000, 1500], [20_000, 12_000]]) {
      const m = model(room({ walls: rectangleWalls(w, l, 100, ids) }));
      const box = roomBox(m);
      const f = frameBox(box, 45, 1200, 800);
      close(f.target, [w / 2000, 1.3, l / 2000]);
      const distance = new Vector3(...f.position).distanceTo(new Vector3(...f.target));
      expect(distance).toBeCloseTo(f.distance, 6);
      expect(f.distance).toBeGreaterThan(f.radius);
      expect(f.maxDistance).toBeGreaterThan(f.distance);
      expect(f.orthoZoom * 2 * f.radius).toBeLessThanOrEqual(800);
    }
  });

  it("labels room, walls, heights and openings with the stored millimeters", () => {
    const m = model(room({ openings: [windowOpening()], obstacles: [obstacle()] }));
    const labels = roomDimensions(m, "ob-1").map((d) => d.label);
    expect(labels).toContain("Gjerësia 4 000 mm");
    expect(labels).toContain("Gjatësia 3 000 mm");
    expect(labels).toContain("Muri A: 4 000 mm · tr. 100");
    expect(labels).toContain("Lartësia 2 600 mm");
    expect(labels).toContain("1 200 × 1 200 · parapeti 900");
    expect(labels).toContain("800 × 100 × 600 mm");
  });
});

// ---------------------------------------------------------------- synchronization with 2D
describe("2D ↔ 3D synchronization", () => {
  beforeEach(() => {
    useRoomEditor.getState().load(room({ openings: [door()], obstacles: [obstacle()] }), "2026-12-16T00:00:00Z", true);
  });

  it("regenerates the 3D room from the document edited in 2D", () => {
    const store = useRoomEditor.getState();
    const before = model(store.doc!);
    expect(store.apply((d) => resizeRectangleRoom(d, 5000, 3500))).toBe(true);
    const after = model(useRoomEditor.getState().doc!);
    expect(after.innerBounds).toEqual({ minX: 0, minY: 0, maxX: 5000, maxY: 3500 });
    expect(after.walls[0].lengthMm).toBe(5000);
    expect(area(after.floor)).toBeCloseTo(17.5, 6);
    // The door stays on its wall; the wall-mounted radiator follows the moved wall.
    close(after.openings[0].center, before.openings[0].center);
    expect(after.obstacles[0].center[0]).toBeCloseTo(4.95);
    // Unchanged geometry keeps its key (GPU buffers are reused); changed walls get a new one.
    expect(after.walls[0].key).not.toBe(before.walls[0].key);
  });

  it("updates openings and heights edited in 2D, and undo restores the same 3D room", () => {
    const store = useRoomEditor.getState();
    const before = model(store.doc!);
    store.apply((d) => updateOpening(d, "door-1", { offsetMm: 1500, widthMm: 1000 }));
    useRoomEditor.getState().apply((d) => ({ ...d, ceilingHeightMm: 2800 }));
    const edited = model(useRoomEditor.getState().doc!);
    close(edited.openings[0].center, [2.0, 1.05, -0.05]);
    expect(meshBounds(edited.walls[2].mesh)!.max[1]).toBeCloseTo(2.8);

    useRoomEditor.getState().undo();
    useRoomEditor.getState().undo();
    expect(model(useRoomEditor.getState().doc!)).toEqual(before);
  });

  it("reproduces the same 3D room after saving and reloading", () => {
    const doc = useRoomEditor.getState().doc!;
    const args = documentToSaveArgs(doc, "2026-12-16T00:00:00Z");
    const reloaded = rowsToDocument(
      { id: doc.id, project_id: doc.projectId, name: args.p_name, room_type: args.p_room_type, ceiling_height_mm: args.p_ceiling_height_mm, updated_at: "x" },
      [...args.p_walls].reverse(), // database order is not significant: walls are sorted by sequence
      args.p_openings,
      args.p_obstacles,
    );
    expect(model(reloaded)).toEqual(model(doc));
  });
});
