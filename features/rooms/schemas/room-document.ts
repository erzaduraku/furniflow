import { z } from "zod";

import { coordinateMm, mm, uuidSchema } from "@/lib/validation/common";
import { OBSTACLE_TYPES, OPENING_SWINGS, OPENING_TYPES, ROOM_TYPES } from "@/lib/validation/room";

// Server-side shape check of a room document sent by the editor. Mirrors the database CHECK constraints;
// geometry rules (closed outline, fits, overlaps) are checked by `validateRoom` afterwards.

const pointSchema = z.object({ x: coordinateMm, y: coordinateMm });

export const wallSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1).max(100).nullable(),
  start: pointSchema,
  end: pointSchema,
  thicknessMm: mm(10, 2000),
  heightMm: mm(100, 10_000).nullable(),
});

export const openingSchema = z.object({
  id: uuidSchema,
  wallId: uuidSchema,
  type: z.enum(OPENING_TYPES),
  offsetMm: mm(0),
  widthMm: mm(50, 10_000),
  heightMm: mm(50, 10_000),
  sillHeightMm: mm(0),
  swing: z.enum(OPENING_SWINGS).nullable(),
  opensInward: z.boolean(),
});

export const obstacleSchema = z.object({
  id: uuidSchema,
  type: z.enum(OBSTACLE_TYPES),
  label: z.string().trim().min(1).max(200).nullable(),
  wallId: uuidSchema.nullable(),
  xMm: coordinateMm,
  yMm: coordinateMm,
  zMm: mm(0),
  widthMm: mm(1),
  depthMm: mm(1),
  heightMm: mm(1),
  rotationDeg: z.number().min(0).lt(360),
});

export const roomDocumentSchema = z.object({
  id: uuidSchema,
  projectId: uuidSchema,
  name: z.string().trim().min(1).max(200),
  roomType: z.enum(ROOM_TYPES),
  ceilingHeightMm: mm(1000, 10_000),
  walls: z.array(wallSchema).max(200),
  openings: z.array(openingSchema).max(500),
  obstacles: z.array(obstacleSchema).max(1000),
});

export const saveRoomInputSchema = z.object({
  expectedUpdatedAt: z.string().min(1),
  doc: roomDocumentSchema,
});
