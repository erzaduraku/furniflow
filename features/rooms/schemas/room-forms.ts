import { z } from "zod";

import { isGeneratedName } from "@/lib/kitchen/room-shapes";
import { OBSTACLE_TYPES, ROOM_TYPES } from "@/lib/validation/room";

// Form schemas (React Hook Form + Zod). Number inputs use `valueAsNumber`, so empty fields arrive as NaN.

const whole = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label}: shkruaj një vlerë.` })
    .refine((n) => !Number.isNaN(n), `${label}: shkruaj një vlerë.`)
    .refine((n) => Number.isInteger(n), `${label}: vetëm milimetra të plotë.`)
    .refine((n) => n >= min && n <= max, `${label}: nga ${min} deri në ${max} mm.`);

/** Optional number: empty (NaN) → null. */
const optionalWhole = (label: string, min: number, max: number) =>
  z
    .number()
    .or(z.nan())
    .nullable()
    .transform((n) => (n === null || Number.isNaN(n) ? null : n))
    .refine((n) => n === null || Number.isInteger(n), `${label}: vetëm milimetra të plotë.`)
    .refine((n) => n === null || (n >= min && n <= max), `${label}: nga ${min} deri në ${max} mm.`);

const COORD = 1_000_000;

export const ROOM_SHAPES = ["rectangle", "polygon"] as const;

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "Shkruaj emrin e dhomës.").max(200, "Emri është shumë i gjatë."),
  roomType: z.enum(ROOM_TYPES),
  shape: z.enum(ROOM_SHAPES),
  widthMm: whole("Gjerësia", 500, 50_000),
  lengthMm: whole("Gjatësia", 500, 50_000),
  ceilingHeightMm: whole("Lartësia e dhomës", 1000, 10_000),
  wallThicknessMm: whole("Trashësia e mureve", 10, 2000),
});
export type CreateRoomValues = z.infer<typeof createRoomSchema>;
export type CreateRoomField = keyof CreateRoomValues;

export const roomPropertiesSchema = z.object({
  name: z.string().trim().min(1, "Shkruaj emrin e dhomës.").max(200, "Emri është shumë i gjatë."),
  roomType: z.enum(ROOM_TYPES),
  ceilingHeightMm: whole("Lartësia e dhomës", 1000, 10_000),
  widthMm: optionalWhole("Gjerësia", 500, 50_000),
  lengthMm: optionalWhole("Gjatësia", 500, 50_000),
  wallThicknessMm: optionalWhole("Trashësia e mureve", 10, 2000),
});
export type RoomPropertiesInput = z.input<typeof roomPropertiesSchema>;
export type RoomPropertiesValues = z.output<typeof roomPropertiesSchema>;

export const wallPropertiesSchema = z.object({
  name: z
    .string()
    .trim()
    .max(100, "Emri është shumë i gjatë.")
    .refine((v) => !isGeneratedName(v), "Shkronjat e mureve i vendos programi. Shkruaj një emër tjetër.")
    .transform((v) => (v === "" ? null : v)),
  lengthMm: whole("Gjatësia", 50, 100_000),
  thicknessMm: whole("Trashësia", 10, 2000),
  heightMm: optionalWhole("Lartësia", 100, 10_000),
  startX: whole("Fillimi X", -COORD, COORD),
  startY: whole("Fillimi Y", -COORD, COORD),
  endX: whole("Fundi X", -COORD, COORD),
  endY: whole("Fundi Y", -COORD, COORD),
});
export type WallPropertiesInput = z.input<typeof wallPropertiesSchema>;
export type WallPropertiesValues = z.output<typeof wallPropertiesSchema>;

export const DOOR_KINDS = ["single", "double", "sliding", "passage"] as const;
export type DoorKind = (typeof DOOR_KINDS)[number];

export const openingPropertiesSchema = z.object({
  wallId: z.uuid(),
  widthMm: whole("Gjerësia", 50, 10_000),
  heightMm: whole("Lartësia", 50, 10_000),
  offsetMm: whole("Largësia nga fillimi i murit", 0, 100_000),
  sillHeightMm: whole("Lartësia e parapetit", 0, 10_000),
  doorKind: z.enum(DOOR_KINDS),
  hinge: z.enum(["left", "right"]),
  opens: z.enum(["inward", "outward"]),
});
export type OpeningPropertiesInput = z.input<typeof openingPropertiesSchema>;
export type OpeningPropertiesValues = z.output<typeof openingPropertiesSchema>;

export const NO_WALL = "none";

export const obstaclePropertiesSchema = z.object({
  type: z.enum(OBSTACLE_TYPES),
  label: z.string().trim().max(200, "Emërtimi është shumë i gjatë.").transform((v) => (v === "" ? null : v)),
  wallId: z.string(),
  widthMm: whole("Gjerësia", 1, 100_000),
  depthMm: whole("Thellësia", 1, 100_000),
  heightMm: whole("Lartësia", 1, 10_000),
  zMm: whole("Lartësia nga dyshemeja", 0, 10_000),
  xMm: whole("X", -COORD, COORD),
  yMm: whole("Y", -COORD, COORD),
  rotationDeg: z
    .number({ error: "Rrotullimi: shkruaj një vlerë." })
    .refine((n) => !Number.isNaN(n), "Rrotullimi: shkruaj një vlerë.")
    .refine((n) => n >= 0 && n < 360, "Rrotullimi: nga 0 deri në 359.99°."),
});
export type ObstaclePropertiesInput = z.input<typeof obstaclePropertiesSchema>;
export type ObstaclePropertiesValues = z.output<typeof obstaclePropertiesSchema>;

export const cornerPropertiesSchema = z.object({
  x: whole("X", -COORD, COORD),
  y: whole("Y", -COORD, COORD),
});
export type CornerPropertiesValues = z.infer<typeof cornerPropertiesSchema>;
