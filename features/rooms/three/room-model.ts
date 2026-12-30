import { ShapeUtils, Vector2 } from "three";

import { wallName } from "@/lib/kitchen/room-shapes";

import { boundsOf, orientation, polygonOf, roomBounds, scale, add } from "../calculations/geometry";
import type { Bounds } from "../calculations/coordinates";
import { obstacleFootprint, OBSTACLE_SPECS, type Footprint } from "../calculations/obstacles";
import { validateRoom, type ValidationIssue } from "../calculations/validation";
import type { Obstacle, ObstacleType, Opening, OpeningSwing, OpeningType, Point, RoomDocument } from "../types";
import { emptyMesh, pushTriangle, type MeshData } from "./mesh";
import { buildWallModel, outwardOf, type WallModel } from "./wall-geometry";
import { mmToWorld, planRotationToWorldY, planToWorld, type Vec3 } from "./units";

/*
 * Converts the canonical room document (the same object the 2D editor edits) into a 3D room model.
 * Pure and deterministic: the same document always produces the same model, so a reloaded room renders
 * identically and every 2D edit is reflected by regenerating from the new document.
 */

export type OpeningModel = {
  id: string;
  type: OpeningType;
  wallId: string;
  wallLabel: string;
  swing: OpeningSwing | null;
  opensInward: boolean;
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
  thicknessMm: number;
  /** Centre of the hole (wall centre line), world units. */
  center: Vec3;
  rotationY: number;
  inwardSign: 1 | -1;
};

export type ObstacleShape = "box" | "cylinder";

export type ObstacleModel = {
  id: string;
  type: ObstacleType;
  name: string;
  wallId: string | null;
  wallLabel: string | null;
  shape: ObstacleShape;
  footprint: Footprint;
  zMm: number;
  heightMm: number;
  /** Centre of the object, world units. */
  center: Vec3;
  /** Width (along its rotation), height, depth in world units. */
  size: Vec3;
  rotationY: number;
};

export type RoomModel = {
  id: string;
  name: string;
  ceilingHeightMm: number;
  /** Inner room polygon (mm). */
  polygon: Point[];
  /** Inner (clear) bounds and outer bounds including wall thickness, mm. */
  innerBounds: Bounds;
  outerBounds: Bounds;
  maxHeightMm: number;
  walls: WallModel[];
  openings: OpeningModel[];
  obstacles: ObstacleModel[];
  floor: MeshData;
  ceiling: MeshData;
  /** Problems that did not stop generation (the affected element is skipped or flagged). */
  warnings: ValidationIssue[];
};

export type RoomModelResult = { ok: true; model: RoomModel } | { ok: false; errors: ValidationIssue[] };

const CYLINDER_TYPES: ObstacleType[] = ["pipe", "drainage"];

/** Issues that make the room outline unusable: no 3D room is generated rather than a wrong one. */
const isFatal = (issue: ValidationIssue) => issue.key === "room:walls" || issue.key === "room:area" || issue.key === "room:height" || issue.key.startsWith("wall:");

/** Obstacle issues that mean required data is missing or invalid: the object is not drawn. */
const skipsObstacle = (issue: ValidationIssue) => /^obstacle:[^:]+:(int|size|wall|rotation)$/.test(issue.key);

/** Triangulates a simple polygon (mm) into a horizontal mesh at `heightMm` facing up or down. */
export function polygonMesh(polygon: Point[], heightMm: number, facing: "up" | "down"): MeshData {
  const mesh = emptyMesh();
  const triangles = ShapeUtils.triangulateShape(
    polygon.map((p) => new Vector2(p.x, p.y)),
    [],
  );
  const normal: Vec3 = facing === "up" ? [0, 1, 0] : [0, -1, 0];
  for (const [a, b, c] of triangles) {
    pushTriangle(mesh, planToWorld(polygon[a], heightMm), planToWorld(polygon[b], heightMm), planToWorld(polygon[c], heightMm), normal);
  }
  return mesh;
}

export function obstacleModel(obstacle: Obstacle, doc: RoomDocument, orient: 1 | -1): ObstacleModel {
  const footprint = obstacleFootprint(obstacle, doc.walls, orient);
  return {
    id: obstacle.id,
    type: obstacle.type,
    name: obstacle.label ?? OBSTACLE_SPECS[obstacle.type].label,
    wallId: obstacle.wallId,
    wallLabel: obstacle.wallId ? wallName(doc.walls, obstacle.wallId) : null,
    shape: CYLINDER_TYPES.includes(obstacle.type) ? "cylinder" : "box",
    footprint,
    zMm: obstacle.zMm,
    heightMm: obstacle.heightMm,
    center: planToWorld(footprint.center, obstacle.zMm + obstacle.heightMm / 2),
    size: [mmToWorld(obstacle.widthMm), mmToWorld(obstacle.heightMm), mmToWorld(obstacle.depthMm)],
    rotationY: planRotationToWorldY(footprint.rotationDeg),
  };
}

export function openingModel(opening: Opening, wall: WallModel): OpeningModel {
  const dir = { x: Math.cos((wall.angleDeg * Math.PI) / 180), y: Math.sin((wall.angleDeg * Math.PI) / 180) };
  const along = opening.offsetMm + opening.widthMm / 2;
  const centerPlan = add(add(wall.start, scale(dir, along)), scale(outwardOf(wall), wall.thicknessMm / 2));
  return {
    id: opening.id,
    type: opening.type,
    wallId: wall.id,
    wallLabel: wall.label,
    swing: opening.swing,
    opensInward: opening.opensInward,
    offsetMm: opening.offsetMm,
    widthMm: opening.widthMm,
    heightMm: opening.heightMm,
    sillHeightMm: opening.sillHeightMm,
    thicknessMm: wall.thicknessMm,
    center: planToWorld(centerPlan, opening.sillHeightMm + opening.heightMm / 2),
    rotationY: wall.rotationY,
    inwardSign: wall.inwardSign,
  };
}

export function buildRoomModel(doc: RoomDocument | null | undefined): RoomModelResult {
  if (!doc) return { ok: false, errors: [{ key: "room:missing", message: "Të dhënat e dhomës nuk u ngarkuan." }] };

  const issues = validateRoom(doc);
  const fatal = issues.filter(isFatal);
  const orient = orientation(doc.walls);
  if (fatal.length > 0 || orient === 0) {
    return { ok: false, errors: fatal.length > 0 ? fatal : [{ key: "room:area", message: "Konturi i dhomës nuk ka sipërfaqe." }] };
  }

  const badOpenings = new Set(issues.filter((i) => i.key.startsWith("opening:")).map((i) => i.target?.id).filter(Boolean));
  const badObstacles = new Set(issues.filter(skipsObstacle).map((i) => i.target?.id).filter(Boolean));
  // Openings that do not fit are not cut into the walls (an invalid hole would be a wrong room).
  const openings = doc.openings.filter((o) => !badOpenings.has(o.id));

  const walls = doc.walls.map((_, i) => buildWallModel(doc.walls, i, orient, doc.ceilingHeightMm, openings, wallName(doc.walls, doc.walls[i].id)));
  const wallsById = new Map(walls.map((w) => [w.id, w]));
  const polygon = polygonOf(doc.walls);

  return {
    ok: true,
    model: {
      id: doc.id,
      name: doc.name,
      ceilingHeightMm: doc.ceilingHeightMm,
      polygon,
      innerBounds: boundsOf(polygon)!,
      outerBounds: roomBounds(doc.walls)!,
      maxHeightMm: Math.max(doc.ceilingHeightMm, ...walls.map((w) => w.heightMm)),
      walls,
      openings: openings.map((o) => openingModel(o, wallsById.get(o.wallId)!)),
      obstacles: doc.obstacles.filter((o) => !badObstacles.has(o.id)).map((o) => obstacleModel(o, doc, orient)),
      floor: polygonMesh(polygon, 0, "up"),
      ceiling: polygonMesh(polygon, doc.ceilingHeightMm, "down"),
      warnings: issues.filter((i) => !isFatal(i) && i.key !== "room:name"),
    },
  };
}
