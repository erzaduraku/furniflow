import { z } from "zod";

import { coordinateMm, jsonObjectSchema, mm, optionalText, requiredText, uuidSchema } from "./common";

export const ROOM_TYPES = [
  "kitchen",
  "bathroom",
  "bedroom",
  "living_room",
  "dining_room",
  "office",
  "hallway",
  "wardrobe",
  "other",
] as const;

export const OPENING_TYPES = ["door", "window", "passage", "other"] as const;
export const OPENING_SWINGS = ["left", "right", "double", "sliding", "none"] as const;

export const OBSTACLE_TYPES = [
  "column",
  "beam",
  "pipe",
  "radiator",
  "socket",
  "switch",
  "vent",
  "window_sill",
  "water_connection",
  "drainage",
  "other",
] as const;

// Each entity has a `*Fields` object without defaults. Insert schemas add the database
// defaults; update schemas are partial and never reset omitted values. Parent ids are
// fixed after creation (a database trigger rejects changes).

// ---------------------------------------------------------------------------- rooms

const roomFields = z.object({
  project_id: uuidSchema,
  name: requiredText(200),
  room_type: z.enum(ROOM_TYPES),
  floor_level: z.number().int().min(-10).max(200),
  ceiling_height_mm: mm(1000, 10_000),
  sort_order: z.number().int(),
  notes: optionalText(5000),
});

export const roomInsertSchema = roomFields.extend({
  room_type: roomFields.shape.room_type.default("other"),
  floor_level: roomFields.shape.floor_level.default(0),
  sort_order: roomFields.shape.sort_order.default(0),
});

export const roomUpdateSchema = roomFields.omit({ project_id: true }).partial();

// ---------------------------------------------------------------------------- walls

const wallFields = z.object({
  room_id: uuidSchema,
  sequence: z.number().int().min(0),
  start_x_mm: coordinateMm,
  start_y_mm: coordinateMm,
  end_x_mm: coordinateMm,
  end_y_mm: coordinateMm,
  thickness_mm: mm(10, 2000),
  height_mm: mm(100, 10_000).nullable().optional(),
});

export const wallInsertSchema = wallFields
  .extend({ thickness_mm: wallFields.shape.thickness_mm.default(100) })
  .refine((wall) => wall.start_x_mm !== wall.end_x_mm || wall.start_y_mm !== wall.end_y_mm, {
    message: "A wall must have a non-zero length.",
    path: ["end_x_mm"],
  });

/** Zero-length checks on partial updates need the stored row; the database CHECK enforces it. */
export const wallUpdateSchema = wallFields.omit({ room_id: true }).partial();

// ---------------------------------------------------------------------------- openings

const openingFields = z.object({
  wall_id: uuidSchema,
  opening_type: z.enum(OPENING_TYPES),
  offset_mm: mm(0),
  width_mm: mm(50, 10_000),
  height_mm: mm(50, 10_000),
  sill_height_mm: mm(0),
  swing: z.enum(OPENING_SWINGS).nullable().optional(),
  properties: jsonObjectSchema,
});

export const openingInsertSchema = openingFields.extend({
  sill_height_mm: openingFields.shape.sill_height_mm.default(0),
  properties: openingFields.shape.properties.default({}),
});

export const openingUpdateSchema = openingFields.omit({ wall_id: true }).partial();

// ---------------------------------------------------------------------------- obstacles

const obstacleFields = z.object({
  room_id: uuidSchema,
  wall_id: uuidSchema.nullable().optional(),
  obstacle_type: z.enum(OBSTACLE_TYPES),
  label: optionalText(200),
  x_mm: coordinateMm,
  y_mm: coordinateMm,
  z_mm: mm(0),
  width_mm: mm(1),
  depth_mm: mm(1),
  height_mm: mm(1),
  rotation_deg: z.number().min(0).lt(360),
  properties: jsonObjectSchema,
});

export const obstacleInsertSchema = obstacleFields.extend({
  z_mm: obstacleFields.shape.z_mm.default(0),
  rotation_deg: obstacleFields.shape.rotation_deg.default(0),
  properties: obstacleFields.shape.properties.default({}),
});

export const obstacleUpdateSchema = obstacleFields.omit({ room_id: true }).partial();

export type RoomInsertInput = z.infer<typeof roomInsertSchema>;
export type WallInsertInput = z.infer<typeof wallInsertSchema>;
export type OpeningInsertInput = z.infer<typeof openingInsertSchema>;
export type ObstacleInsertInput = z.infer<typeof obstacleInsertSchema>;
