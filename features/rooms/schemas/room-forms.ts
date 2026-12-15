import { z } from "zod";

import { OBSTACLE_TYPES, ROOM_TYPES } from "@/lib/validation/room";

// Form schemas (React Hook Form + Zod). Number inputs use `valueAsNumber`, so empty fields arrive as NaN.

const whole = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label} is required.` })
    .refine((n) => !Number.isNaN(n), `${label} is required.`)
    .refine((n) => Number.isInteger(n), `${label} must be whole millimeters.`)
    .refine((n) => n >= min && n <= max, `${label} must be between ${min} and ${max} mm.`);

/** Optional number: empty (NaN) → null. */
const optionalWhole = (label: string, min: number, max: number) =>
  z
    .number()
    .or(z.nan())
    .nullable()
    .transform((n) => (n === null || Number.isNaN(n) ? null : n))
    .refine((n) => n === null || Number.isInteger(n), `${label} must be whole millimeters.`)
    .refine((n) => n === null || (n >= min && n <= max), `${label} must be between ${min} and ${max} mm.`);

const COORD = 1_000_000;

export const ROOM_SHAPES = ["rectangle", "polygon"] as const;

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "Enter a room name.").max(200),
  roomType: z.enum(ROOM_TYPES),
  shape: z.enum(ROOM_SHAPES),
  widthMm: whole("Width", 500, 50_000),
  lengthMm: whole("Length", 500, 50_000),
  ceilingHeightMm: whole("Room height", 1000, 10_000),
  wallThicknessMm: whole("Wall thickness", 10, 2000),
});
export type CreateRoomValues = z.infer<typeof createRoomSchema>;
export type CreateRoomField = keyof CreateRoomValues;

export const roomPropertiesSchema = z.object({
  name: z.string().trim().min(1, "Enter a room name.").max(200),
  roomType: z.enum(ROOM_TYPES),
  ceilingHeightMm: whole("Room height", 1000, 10_000),
  widthMm: optionalWhole("Width", 500, 50_000),
  lengthMm: optionalWhole("Length", 500, 50_000),
  wallThicknessMm: optionalWhole("Wall thickness", 10, 2000),
});
export type RoomPropertiesInput = z.input<typeof roomPropertiesSchema>;
export type RoomPropertiesValues = z.output<typeof roomPropertiesSchema>;

export const wallPropertiesSchema = z.object({
  name: z.string().trim().max(100).transform((v) => (v === "" ? null : v)),
  lengthMm: whole("Length", 50, 100_000),
  thicknessMm: whole("Thickness", 10, 2000),
  heightMm: optionalWhole("Height", 100, 10_000),
  startX: whole("Start X", -COORD, COORD),
  startY: whole("Start Y", -COORD, COORD),
  endX: whole("End X", -COORD, COORD),
  endY: whole("End Y", -COORD, COORD),
});
export type WallPropertiesInput = z.input<typeof wallPropertiesSchema>;
export type WallPropertiesValues = z.output<typeof wallPropertiesSchema>;

export const DOOR_KINDS = ["single", "double", "sliding", "passage"] as const;
export type DoorKind = (typeof DOOR_KINDS)[number];

export const openingPropertiesSchema = z.object({
  wallId: z.uuid(),
  widthMm: whole("Width", 50, 10_000),
  heightMm: whole("Height", 50, 10_000),
  offsetMm: whole("Distance from wall start", 0, 100_000),
  sillHeightMm: whole("Sill height", 0, 10_000),
  doorKind: z.enum(DOOR_KINDS),
  hinge: z.enum(["left", "right"]),
  opens: z.enum(["inward", "outward"]),
});
export type OpeningPropertiesInput = z.input<typeof openingPropertiesSchema>;
export type OpeningPropertiesValues = z.output<typeof openingPropertiesSchema>;

export const NO_WALL = "none";

export const obstaclePropertiesSchema = z.object({
  type: z.enum(OBSTACLE_TYPES),
  label: z.string().trim().max(200).transform((v) => (v === "" ? null : v)),
  wallId: z.string(),
  widthMm: whole("Width", 1, 100_000),
  depthMm: whole("Depth", 1, 100_000),
  heightMm: whole("Height", 1, 10_000),
  zMm: whole("Height above floor", 0, 10_000),
  xMm: whole("X", -COORD, COORD),
  yMm: whole("Y", -COORD, COORD),
  rotationDeg: z
    .number({ error: "Rotation is required." })
    .refine((n) => !Number.isNaN(n), "Rotation is required.")
    .refine((n) => n >= 0 && n < 360, "Rotation must be between 0 and 359.99°."),
});
export type ObstaclePropertiesInput = z.input<typeof obstaclePropertiesSchema>;
export type ObstaclePropertiesValues = z.output<typeof obstaclePropertiesSchema>;

export const cornerPropertiesSchema = z.object({
  x: whole("X", -COORD, COORD),
  y: whole("Y", -COORD, COORD),
});
export type CornerPropertiesValues = z.infer<typeof cornerPropertiesSchema>;
