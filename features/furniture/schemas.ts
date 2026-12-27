import { z } from "zod";

import { CABINET_TYPE_IDS, getWorkshopPreset } from "@/engines/cabinet";
import { coordinateMm, requiredText, uuidSchema } from "@/lib/validation/common";

import { roomMaterialDefaultsShape } from "./materials/validity";

/** A new cabinet starts either from a type's defaults or from a workshop preset (which sets its own type). */
export const createFurnitureSchema = z
  .object({
    name: requiredText(120),
    type: z.enum(CABINET_TYPE_IDS, "Zgjidh llojin e kutisë.").optional(),
    preset: z
      .string()
      .refine((id) => getWorkshopPreset(id) !== null, "Shablloni i punëtorisë nuk ekziston.")
      .optional(),
  })
  .refine((v) => (v.type === undefined) !== (v.preset === undefined), { message: "Zgjidh llojin e kutisë.", path: ["type"] });

/** The configuration itself is validated by the cabinet engine (Zod schema plus construction rules). */
export const saveFurnitureSchema = z.object({
  id: uuidSchema,
  projectId: uuidSchema,
  name: requiredText(120),
  config: z.unknown(),
  expectedUpdatedAt: z.string().min(1),
});

// ---------------------------------------------------------------------------- placement editor

const placementSchema = z.object({
  xMm: coordinateMm,
  yMm: coordinateMm,
  elevationMm: z.number().int().min(0).max(10_000),
  rotationDeg: z.number().finite().min(0).lt(360),
});

const expectedUpdatedAt = z.string().min(1).nullable();

const layoutCabinetSchema = z.object({
  id: uuidSchema,
  name: requiredText(120),
  /** Validated by the cabinet engine. */
  config: z.unknown(),
  placement: placementSchema,
  allowOverlap: z.boolean(),
  expectedUpdatedAt,
  changed: z.boolean(),
});

const overhangMm = z.number().int().min(0).max(1000);

const layoutCountertopSchema = z.object({
  id: uuidSchema,
  name: requiredText(120),
  placement: placementSchema,
  lengthMm: z.number().int().min(1).max(20_000),
  depthMm: z.number().int().min(1).max(3000),
  thicknessMm: z.number().int().min(6).max(150),
  overhang: z.object({ front: overhangMm, back: overhangMm, left: overhangMm, right: overhangMm }),
  materialId: z.string().trim().min(1).max(100).nullable(),
  cabinetIds: z.array(uuidSchema).max(200),
  expectedUpdatedAt,
  changed: z.boolean(),
});

const layoutObjectSchema = z.object({
  id: uuidSchema,
  /** Checked against the object catalog by the save action. */
  catalogId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/),
  name: requiredText(120),
  placement: placementSchema,
  allowOverlap: z.boolean(),
  expectedUpdatedAt,
  changed: z.boolean(),
});

/** The whole layout of the room is sent (it is validated as a whole); only `changed` rows are written. */
export const saveLayoutSchema = z.object({
  projectId: uuidSchema,
  roomId: uuidSchema,
  cabinets: z.array(layoutCabinetSchema).max(500),
  countertops: z.array(layoutCountertopSchema).max(200),
  deletedCabinetIds: z.array(uuidSchema).max(500),
  deletedCountertopIds: z.array(uuidSchema).max(200),
  objects: z.array(layoutObjectSchema).max(300).default([]),
  deletedObjectIds: z.array(uuidSchema).max(300).default([]),
  /** Room defaults (known keys only; ids are checked against the catalog by the save action). */
  materialDefaults: roomMaterialDefaultsShape.default({}),
  materialDefaultsChanged: z.boolean().default(false),
});

export type SaveLayoutInput = z.input<typeof saveLayoutSchema>;
