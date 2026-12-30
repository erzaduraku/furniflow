import { wallName } from "@/lib/kitchen/room-shapes";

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

  if (!doc.name.trim()) push("room:name", "Dhoma duhet të ketë një emër.", room);
  if (!Number.isInteger(doc.ceilingHeightMm) || doc.ceilingHeightMm < 1000 || doc.ceilingHeightMm > 10_000) {
    push("room:height", "Lartësia e dhomës duhet të jetë nga 1000 deri në 10000 mm.", room);
  }

  // ------------------------------------------------------------------ walls
  const { walls } = doc;
  const nameOf = (i: number) => wallName(walls, walls[i].id);
  if (walls.length < 3) push("room:walls", "Dhoma duhet të ketë së paku 3 mure që formojnë një kontur të mbyllur.", room);

  walls.forEach((wall, i) => {
    const target = { kind: "wall" as const, id: wall.id };
    if (![wall.start.x, wall.start.y, wall.end.x, wall.end.y].every(isWhole)) {
      push(`wall:${wall.id}:coords`, `${nameOf(i)}: koordinatat nuk janë të vlefshme.`, target);
    }
    if (wallLength(wall) < MIN_WALL_LENGTH_MM) {
      push(`wall:${wall.id}:length`, `${nameOf(i)} është më i shkurtër se ${MIN_WALL_LENGTH_MM} mm.`, target);
    }
    if (!Number.isInteger(wall.thicknessMm) || wall.thicknessMm < 10 || wall.thicknessMm > 2000) {
      push(`wall:${wall.id}:thickness`, `${nameOf(i)}: trashësia duhet të jetë nga 10 deri në 2000 mm.`, target);
    }
    if (wall.heightMm !== null && (!Number.isInteger(wall.heightMm) || wall.heightMm < 100 || wall.heightMm > 10_000)) {
      push(`wall:${wall.id}:height`, `${nameOf(i)}: lartësia duhet të jetë nga 100 deri në 10000 mm.`, target);
    }
  });

  for (const i of connectionGaps(walls)) {
    push(`wall:${walls[i].id}:gap`, `${nameOf(i)} dhe ${nameOf(nextIndex(i, walls.length))} nuk janë të lidhur.`, {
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
          push(`wall:${walls[i].id}:cross:${walls[j].id}`, `${nameOf(i)} dhe ${nameOf(j)} kryqëzohen.`, { kind: "wall", id: walls[i].id });
        }
      }
    }
    if (Math.abs(signedArea(polygonOf(walls))) < 10_000) push("room:area", "Konturi i dhomës nuk ka sipërfaqe.", room);
  }

  // ------------------------------------------------------------------ openings
  const wallsById = new Map(walls.map((w, i) => [w.id, { wall: w, index: i }]));
  for (const o of doc.openings) {
    const target = { kind: "opening" as const, id: o.id };
    const entry = wallsById.get(o.wallId);
    const label = o.type === "window" ? "Dritarja" : o.type === "door" ? "Dera" : "Hapja";
    if (!entry) {
      push(`opening:${o.id}:wall`, `${label}: muri i saj nuk ekziston më.`, target);
      continue;
    }
    const where = `${label} te ${nameOf(entry.index)}`;
    if (![o.offsetMm, o.widthMm, o.heightMm, o.sillHeightMm].every(Number.isInteger)) {
      push(`opening:${o.id}:int`, `${where}: masat duhet të jenë milimetra të plotë.`, target);
    }
    if (o.widthMm < MIN_OPENING_MM || o.heightMm < MIN_OPENING_MM) {
      push(`opening:${o.id}:size`, `${where}: gjerësia dhe lartësia duhet të jenë së paku ${MIN_OPENING_MM} mm.`, target);
    }
    if (o.sillHeightMm < 0) push(`opening:${o.id}:sill`, `${where}: parapeti nuk mund të jetë negativ.`, target);
    const len = Math.round(wallLength(entry.wall));
    if (o.offsetMm < 0 || openingEnd(o) > len) {
      push(`opening:${o.id}:fit`, `${where} nuk hyn: zë ${o.offsetMm}–${openingEnd(o)} mm, kurse muri është ${len} mm.`, target);
    }
    const wallHeight = entry.wall.heightMm ?? doc.ceilingHeightMm;
    if (o.sillHeightMm + o.heightMm > wallHeight) {
      push(`opening:${o.id}:height`, `${where} është më e lartë se muri (${wallHeight} mm).`, target);
    }
  }
  for (const [a, b] of findOverlappingOpenings(doc.openings)) {
    const entry = wallsById.get(a.wallId);
    push(`opening:${a.id}:overlap:${b.id}`, `Hapjet mbivendosen te ${entry ? nameOf(entry.index) : "një mur"}.`, { kind: "opening", id: b.id });
  }

  // ------------------------------------------------------------------ obstacles
  const orient = orientation(walls);
  const polygon = polygonOf(walls);
  for (const ob of doc.obstacles) {
    const target = { kind: "obstacle" as const, id: ob.id };
    const name = ob.label ?? OBSTACLE_SPECS[ob.type].label;
    if (![ob.xMm, ob.yMm, ob.zMm, ob.widthMm, ob.depthMm, ob.heightMm].every(isWhole)) {
      push(`obstacle:${ob.id}:int`, `${name}: pozicioni dhe masat duhet të jenë milimetra të plotë.`, target);
    }
    if (ob.widthMm <= 0 || ob.depthMm <= 0 || ob.heightMm <= 0) {
      push(`obstacle:${ob.id}:size`, `${name}: gjerësia, thellësia dhe lartësia duhet të jenë më të mëdha se 0.`, target);
    }
    if (ob.zMm < 0) push(`obstacle:${ob.id}:z`, `${name}: lartësia nga dyshemeja nuk mund të jetë negative.`, target);
    if (!(ob.rotationDeg >= 0 && ob.rotationDeg < 360)) {
      push(`obstacle:${ob.id}:rotation`, `${name}: rrotullimi duhet të jetë nga 0 deri në 359.99°.`, target);
    }
    if (ob.zMm + ob.heightMm > doc.ceilingHeightMm) {
      push(`obstacle:${ob.id}:ceiling`, `${name}: del mbi tavan.`, target);
    }

    if (ob.wallId) {
      const entry = wallsById.get(ob.wallId);
      if (!entry) {
        push(`obstacle:${ob.id}:wall`, `${name}: muri ku është vendosur nuk ekziston më.`, target);
        continue;
      }
      const len = Math.round(wallLength(entry.wall));
      if (ob.xMm < 0 || ob.xMm + ob.widthMm > len || ob.yMm < 0) {
        push(`obstacle:${ob.id}:fit`, `${name}: nuk hyn te ${nameOf(entry.index)} (${len} mm).`, target);
      }
    } else if (OBSTACLE_SPECS[ob.type].mounting === "wall") {
      push(`obstacle:${ob.id}:mount`, `${name}: duhet të vendoset në një mur.`, target);
    }

    if (walls.length >= 3 && orient !== 0) {
      const corners = footprintCorners(obstacleFootprint(ob, walls, orient));
      const inside = corners.every((c) => pointInPolygon(c, polygon, OUTSIDE_TOLERANCE_MM));
      if (!inside) push(`obstacle:${ob.id}:outside`, `${name}: është jashtë dhomës.`, target);
    }
  }

  return issues;
}

/** Issues present in `after` but not in `before`: the problems an edit would introduce. */
export function newIssues(before: ValidationIssue[], after: ValidationIssue[]): ValidationIssue[] {
  const known = new Set(before.map((i) => i.key));
  return after.filter((i) => !known.has(i.key));
}
