import type { Json } from "@/types/database";

import type { Obstacle, ObstacleType, Opening, OpeningSwing, OpeningType, RoomDocument, RoomType, Wall } from "./types";

// Mapping between database rows (snake_case, integer mm) and the editor document. No pixels are ever stored.

export type RoomRow = { id: string; project_id: string; name: string; room_type: string; ceiling_height_mm: number; updated_at: string };
export type WallRow = {
  id: string;
  sequence: number;
  name?: string | null;
  start_x_mm: number;
  start_y_mm: number;
  end_x_mm: number;
  end_y_mm: number;
  thickness_mm: number;
  height_mm: number | null;
};
export type OpeningRow = {
  id: string;
  wall_id: string;
  opening_type: string;
  offset_mm: number;
  width_mm: number;
  height_mm: number;
  sill_height_mm: number;
  swing: string | null;
  properties: Json;
};
export type ObstacleRow = {
  id: string;
  wall_id: string | null;
  obstacle_type: string;
  label: string | null;
  x_mm: number;
  y_mm: number;
  z_mm: number;
  width_mm: number;
  depth_mm: number;
  height_mm: number;
  rotation_deg: number;
};

const prop = (properties: Json, key: string): Json | undefined =>
  properties && typeof properties === "object" && !Array.isArray(properties) ? properties[key] : undefined;

export function rowsToDocument(room: RoomRow, walls: WallRow[], openings: OpeningRow[], obstacles: ObstacleRow[]): RoomDocument {
  return {
    id: room.id,
    projectId: room.project_id,
    name: room.name,
    // Values are limited by database CHECK constraints.
    roomType: room.room_type as RoomType,
    ceilingHeightMm: room.ceiling_height_mm,
    walls: [...walls]
      .sort((a, b) => a.sequence - b.sequence)
      .map<Wall>((w) => ({
        id: w.id,
        name: w.name ?? null,
        start: { x: w.start_x_mm, y: w.start_y_mm },
        end: { x: w.end_x_mm, y: w.end_y_mm },
        thicknessMm: w.thickness_mm,
        heightMm: w.height_mm,
      })),
    openings: openings.map<Opening>((o) => ({
      id: o.id,
      wallId: o.wall_id,
      type: o.opening_type as OpeningType,
      offsetMm: o.offset_mm,
      widthMm: o.width_mm,
      heightMm: o.height_mm,
      sillHeightMm: o.sill_height_mm,
      swing: o.swing as OpeningSwing | null,
      opensInward: prop(o.properties, "opens") !== "outward",
    })),
    obstacles: obstacles.map<Obstacle>((o) => ({
      id: o.id,
      type: o.obstacle_type as ObstacleType,
      label: o.label,
      wallId: o.wall_id,
      xMm: o.x_mm,
      yMm: o.y_mm,
      zMm: o.z_mm,
      widthMm: o.width_mm,
      depthMm: o.depth_mm,
      heightMm: o.height_mm,
      rotationDeg: Number(o.rotation_deg),
    })),
  };
}

/** Arguments for `save_room_layout` (ids lower-cased: the function matches them as text). */
export function documentToSaveArgs(doc: RoomDocument, expectedUpdatedAt: string) {
  const id = (value: string) => value.toLowerCase();
  return {
    p_room_id: doc.id,
    p_expected_updated_at: expectedUpdatedAt,
    p_name: doc.name.trim(),
    p_room_type: doc.roomType,
    p_ceiling_height_mm: doc.ceilingHeightMm,
    p_walls: wallsToJson(doc.walls),
    p_openings: doc.openings.map((o) => ({
      id: id(o.id),
      wall_id: id(o.wallId),
      opening_type: o.type,
      offset_mm: o.offsetMm,
      width_mm: o.widthMm,
      height_mm: o.heightMm,
      sill_height_mm: o.sillHeightMm,
      swing: o.swing,
      properties: o.type === "door" ? { opens: o.opensInward ? "inward" : "outward" } : {},
    })),
    p_obstacles: doc.obstacles.map((o) => ({
      id: id(o.id),
      wall_id: o.wallId ? id(o.wallId) : null,
      obstacle_type: o.type,
      label: o.label,
      x_mm: o.xMm,
      y_mm: o.yMm,
      z_mm: o.zMm,
      width_mm: o.widthMm,
      depth_mm: o.depthMm,
      height_mm: o.heightMm,
      rotation_deg: o.rotationDeg,
      properties: {},
    })),
  };
}

export function wallsToJson(walls: Wall[]) {
  return walls.map((w, sequence) => ({
    id: w.id.toLowerCase(),
    sequence,
    name: w.name,
    start_x_mm: w.start.x,
    start_y_mm: w.start.y,
    end_x_mm: w.end.x,
    end_y_mm: w.end.y,
    thickness_mm: w.thicknessMm,
    height_mm: w.heightMm,
  }));
}
