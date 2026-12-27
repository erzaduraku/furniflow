import { z } from "zod";

import { ROOM_MATERIAL_KEYS, type RoomMaterialDefaults, type RoomMaterialKey } from "@/engines/cabinet";

import { ROOM_PART_LABELS } from "../labels";
import { findMaterial, groupOf, type CatalogMaterial, type MaterialCatalog, type MaterialGroup } from "./catalog";

/*
 * Which materials a part may use. A "role" is what the material is for: the room-default keys double as roles, so
 * a cabinet slot maps onto one of them (door → front, side → body, …). Ceramics (group "stone") are only valid for
 * the countertop and the wall.
 */
export type MaterialRole = RoomMaterialKey;

/** Picker tabs ("Iverica/MDF", "Banaku", "Pllaka (Evora)", "Metal") as catalog groups. */
export const PICKER_TABS = [
  { id: "board", label: "Iverica/MDF", groups: ["mdf", "melamine", "laminate", "wood", "veneer", "gloss", "matte", "acrylic", "glass"] },
  { id: "worktop", label: "Banaku", groups: ["countertop"] },
  { id: "ceramic", label: "Pllaka (Evora)", groups: ["stone"] },
  { id: "metal", label: "Metal", groups: ["metal"] },
] as const satisfies readonly { id: string; label: string; groups: readonly MaterialGroup[] }[];
export type PickerTabId = (typeof PICKER_TABS)[number]["id"];

const VALID_GROUPS: Record<MaterialRole, ReadonlySet<MaterialGroup>> = {
  front: new Set(["mdf", "melamine", "laminate", "wood", "veneer", "gloss", "matte", "acrylic", "glass"]),
  body: new Set(["mdf", "melamine", "laminate", "wood", "veneer", "gloss", "matte"]),
  plinth: new Set(["mdf", "melamine", "laminate", "wood", "veneer", "gloss", "matte", "metal"]),
  handle: new Set(["metal"]),
  countertop: new Set(["countertop", "stone", "laminate", "wood"]),
  wall: new Set(["stone", "gloss", "matte"]),
  floor: new Set(["wood", "laminate"]),
};

export function isMaterialValidFor(role: MaterialRole, material: Pick<CatalogMaterial, "category" | "roughness">): boolean {
  return VALID_GROUPS[role].has(groupOf(material));
}

/** Picker tab of a material, or null when it belongs to none (group "other"). */
export function pickerTabOf(material: Pick<CatalogMaterial, "category" | "roughness">): PickerTabId | null {
  const group = groupOf(material);
  return PICKER_TABS.find((tab) => (tab.groups as readonly MaterialGroup[]).includes(group))?.id ?? null;
}

/** Existing thickness rule: a catalog thickness that differs from the board's is flagged by manufacturing. */
export function thicknessMismatch(material: Pick<CatalogMaterial, "thicknessMm">, boardThicknessMm: number | null): boolean {
  return material.thicknessMm != null && boardThicknessMm != null && material.thicknessMm !== boardThicknessMm;
}

/** Shape of rooms.material_defaults: known keys only, each a material id (empty object = no defaults). */
export const roomMaterialDefaultsShape = z.strictObject(
  Object.fromEntries(ROOM_MATERIAL_KEYS.map((key) => [key, z.string().trim().min(1).max(100).optional()])) as Record<
    RoomMaterialKey,
    z.ZodOptional<z.ZodString>
  >,
);

/** Full check against the catalog: every id must exist and suit its key (ceramics only for countertop/wall, …). */
export function roomMaterialDefaultsSchema(catalog: MaterialCatalog) {
  return roomMaterialDefaultsShape.superRefine((value, ctx) => {
    for (const key of ROOM_MATERIAL_KEYS) {
      const id = value[key];
      if (!id) continue;
      const material = findMaterial(catalog, id);
      if (!material) ctx.addIssue({ code: "custom", path: [key], message: `Material i panjohur "${id}".` });
      else if (!isMaterialValidFor(key, material)) ctx.addIssue({ code: "custom", path: [key], message: `"${material.name}" nuk mund të përdoret për: ${ROOM_PART_LABELS[key]}.` });
    }
  });
}

/** Stored JSON → defaults; anything unreadable becomes "no defaults" (the resolver then uses the workshop boards). */
export function readRoomMaterialDefaults(json: unknown): RoomMaterialDefaults {
  const parsed = roomMaterialDefaultsShape.safeParse(json);
  return parsed.success ? parsed.data : {};
}
