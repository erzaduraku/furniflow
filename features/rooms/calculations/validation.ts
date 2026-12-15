import { footprintCorners, obstacleFootprint, OBSTACLE_SPECS } from "./obstacles";
import { orientation, pointInPolygon, polygonOf, segmentsIntersect, signedArea, wallLength } from "./geometry";
import { findOverlappingOpenings, MIN_OPENING_MM, openingEnd } from "./openings";
import { connectionGaps, MIN_WALL_LENGTH_MM, nextIndex } from "./walls";
import type { ItemKind, RoomDocument } from "../types";

export type ValidationIssue = {
  /** Stable identity, used to tell new problems from existing ones. */
  key: string;
  message: string;
  target?: { kind: ItemKind | "room"; id: string };
};

const COORDINATE_LIMIT = 1_000_000;
const OUTSIDE_TOLERANCE_MM = 1;

const isWhole = (n: number) => Number.isInteger(n) && Math.abs(n) <= COORDINATE_LIMIT;

/** Validates a room; returns every problem found (empty when the room can be saved). */
export function validateRoom(doc: RoomDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const room = { kind: "room" as const, id: doc.id };
  const push = (key: string, message: string, target?: ValidationIssue["target"]) => issues.push({ key, message, target });

  if (!doc.name.trim()) push("room:name", "The room needs a name.", room);
  if (!Number.isInteger(doc.ceilingHeightMm) || doc.ceilingHeightMm < 1000 || doc.ceilingHeightMm > 10_000) {
    push("room:height", "Room height must be between 1000 and 10000 mm.", room);
  }

  // ------------------------------------------------------------------ walls
  const { walls } = doc;
  const wallName = (i: number) => walls[i].name ?? `Wall ${i + 1}`;
  if (walls.length < 3) push("room:walls", "A room needs at least 3 walls forming a closed outline.", room);

  walls.forEach((wall, i) => {
    const target = { kind: "wall" as const, id: wall.id };
    if (![wall.start.x, wall.start.y, wall.end.x, wall.end.y].every(isWhole)) {
      push(`wall:${wall.id}:coords`, `${wallName(i)} has invalid coordinates.`, target);
    }
    if (wallLength(wall) < MIN_WALL_LENGTH_MM) {
      push(`wall:${wall.id}:length`, `${wallName(i)} is shorter than ${MIN_WALL_LENGTH_MM} mm.`, target);
    }
    if (!Number.isInteger(wall.thicknessMm) || wall.thicknessMm < 10 || wall.thicknessMm > 2000) {
      push(`wall:${wall.id}:thickness`, `${wallName(i)}: thickness must be between 10 and 2000 mm.`, target);
    }
    if (wall.heightMm !== null && (!Number.isInteger(wall.heightMm) || wall.heightMm < 100 || wall.heightMm > 10_000)) {
      push(`wall:${wall.id}:height`, `${wallName(i)}: height must be between 100 and 10000 mm.`, target);
    }
  });

  for (const i of connectionGaps(walls)) {
    push(`wall:${walls[i].id}:gap`, `${wallName(i)} is not connected to ${wallName(nextIndex(i, walls.length))}.`, {
      kind: "wall",
      id: walls[i].id,
    });
  }

  if (walls.length >= 3) {
    for (let i = 0; i < walls.length; i++) {
      for (let j = i + 1; j < walls.length; j++) {
        const adjacent = j === i + 1 || (i === 0 && j === walls.length - 1);
        if (adjacent) continue;
        if (segmentsIntersect(walls[i].start, walls[i].end, walls[j].start, walls[j].end)) {
          push(`wall:${walls[i].id}:cross:${walls[j].id}`, `${wallName(i)} crosses ${wallName(j)}.`, { kind: "wall", id: walls[i].id });
        }
      }
    }
    if (Math.abs(signedArea(polygonOf(walls))) < 10_000) push("room:area", "The room outline has no area.", room);
  }

  // ------------------------------------------------------------------ openings
  const wallsById = new Map(walls.map((w, i) => [w.id, { wall: w, index: i }]));
  for (const o of doc.openings) {
    const target = { kind: "opening" as const, id: o.id };
    const entry = wallsById.get(o.wallId);
    const label = o.type === "window" ? "Window" : o.type === "door" ? "Door" : "Opening";
    if (!entry) {
      push(`opening:${o.id}:wall`, `${label} is not attached to an existing wall.`, target);
      continue;
    }
    const where = `${label} on ${wallName(entry.index)}`;
    if (![o.offsetMm, o.widthMm, o.heightMm, o.sillHeightMm].every(Number.isInteger)) {
      push(`opening:${o.id}:int`, `${where}: measurements must be whole millimeters.`, target);
    }
    if (o.widthMm < MIN_OPENING_MM || o.heightMm < MIN_OPENING_MM) {
      push(`opening:${o.id}:size`, `${where} must be at least ${MIN_OPENING_MM} mm wide and high.`, target);
    }
    if (o.sillHeightMm < 0) push(`opening:${o.id}:sill`, `${where}: sill height cannot be negative.`, target);
    const len = Math.round(wallLength(entry.wall));
    if (o.offsetMm < 0 || openingEnd(o) > len) {
      push(`opening:${o.id}:fit`, `${where} does not fit: it spans ${o.offsetMm}–${openingEnd(o)} mm on a ${len} mm wall.`, target);
    }
    const wallHeight = entry.wall.heightMm ?? doc.ceilingHeightMm;
    if (o.sillHeightMm + o.heightMm > wallHeight) {
      push(`opening:${o.id}:height`, `${where} is taller than the wall (${wallHeight} mm).`, target);
    }
  }
  for (const [a, b] of findOverlappingOpenings(doc.openings)) {
    const entry = wallsById.get(a.wallId);
    push(`opening:${a.id}:overlap:${b.id}`, `Openings overlap on ${entry ? wallName(entry.index) : "a wall"}.`, { kind: "opening", id: b.id });
  }

  // ------------------------------------------------------------------ obstacles
  const orient = orientation(walls);
  const polygon = polygonOf(walls);
  for (const ob of doc.obstacles) {
    const target = { kind: "obstacle" as const, id: ob.id };
    const name = ob.label ?? OBSTACLE_SPECS[ob.type].label;
    if (![ob.xMm, ob.yMm, ob.zMm, ob.widthMm, ob.depthMm, ob.heightMm].every(isWhole)) {
      push(`obstacle:${ob.id}:int`, `${name}: positions and sizes must be whole millimeters.`, target);
    }
    if (ob.widthMm <= 0 || ob.depthMm <= 0 || ob.heightMm <= 0) {
      push(`obstacle:${ob.id}:size`, `${name}: width, depth and height must be positive.`, target);
    }
    if (ob.zMm < 0) push(`obstacle:${ob.id}:z`, `${name}: height above floor cannot be negative.`, target);
    if (!(ob.rotationDeg >= 0 && ob.rotationDeg < 360)) {
      push(`obstacle:${ob.id}:rotation`, `${name}: rotation must be between 0 and 359.99°.`, target);
    }
    if (ob.zMm + ob.heightMm > doc.ceilingHeightMm) {
      push(`obstacle:${ob.id}:ceiling`, `${name} is higher than the ceiling.`, target);
    }

    if (ob.wallId) {
      const entry = wallsById.get(ob.wallId);
      if (!entry) {
        push(`obstacle:${ob.id}:wall`, `${name} is attached to a wall that no longer exists.`, target);
        continue;
      }
      const len = Math.round(wallLength(entry.wall));
      if (ob.xMm < 0 || ob.xMm + ob.widthMm > len || ob.yMm < 0) {
        push(`obstacle:${ob.id}:fit`, `${name} does not fit on ${wallName(entry.index)} (${len} mm).`, target);
      }
    } else if (OBSTACLE_SPECS[ob.type].mounting === "wall") {
      push(`obstacle:${ob.id}:mount`, `${name} must be attached to a wall.`, target);
    }

    if (walls.length >= 3 && orient !== 0) {
      const corners = footprintCorners(obstacleFootprint(ob, walls, orient));
      const inside = corners.every((c) => pointInPolygon(c, polygon, OUTSIDE_TOLERANCE_MM));
      if (!inside) push(`obstacle:${ob.id}:outside`, `${name} is outside the room.`, target);
    }
  }

  return issues;
}

/** Issues present in `after` but not in `before`: the problems an edit would introduce. */
export function newIssues(before: ValidationIssue[], after: ValidationIssue[]): ValidationIssue[] {
  const known = new Set(before.map((i) => i.key));
  return after.filter((i) => !known.has(i.key));
}
