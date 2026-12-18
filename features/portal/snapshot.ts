import { z } from "zod";

import type { StoredLayout } from "@/features/furniture/layout/persistence";
import { rowsToLayout, type CountertopRow, type PlacedFurnitureRow } from "@/features/furniture/layout/persistence";
import { rowsToDocument, type ObstacleRow, type OpeningRow, type WallRow } from "@/features/rooms/persistence";
import { readRoomMaterialDefaults } from "@/features/furniture/materials/validity";
import type { RoomDocument } from "@/features/rooms/types";
import type { Json } from "@/types/database";

// A published design review stores the canonical design rows exactly as the database read them
// (`private.project_design_snapshot`). They are turned back into editor documents with the same mappers the editors
// use, so the client sees the published version of the one canonical model, never a second model.

const num = z.union([z.number(), z.string()]).transform(Number);
const roomSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  name: z.string(),
  room_type: z.string(),
  ceiling_height_mm: z.number(),
  /** Only present when the room has default materials (see private.project_design_snapshot). */
  material_defaults: z.unknown().optional(),
});
const wallSchema = z.object({
  id: z.string(),
  sequence: z.number(),
  name: z.string().nullable().optional(),
  start_x_mm: z.number(),
  start_y_mm: z.number(),
  end_x_mm: z.number(),
  end_y_mm: z.number(),
  thickness_mm: z.number(),
  height_mm: z.number().nullable(),
});
const roomEntrySchema = z.object({
  room: roomSchema,
  walls: z.array(wallSchema),
  openings: z.array(z.looseObject({ id: z.string(), wall_id: z.string() })),
  obstacles: z.array(z.looseObject({ id: z.string(), rotation_deg: num })),
  furniture: z.array(z.looseObject({ id: z.string(), config: z.unknown(), rotation_deg: num })),
  countertops: z.array(z.looseObject({ id: z.string(), rotation_deg: num })),
});
const snapshotSchema = z.object({ format: z.literal(1), rooms: z.array(roomEntrySchema) });

export type PublishedRoom = {
  doc: RoomDocument;
  layout: StoredLayout;
  /** Furniture rows whose configuration could not be read (not shown). */
  unreadable: number;
  furniture: { id: string; name: string; widthMm: number; heightMm: number; depthMm: number; category: string; cabinetType: string }[];
};

export type PublishedDesign = { rooms: PublishedRoom[] };

/** Parses a stored snapshot. Returns null when it is not a snapshot this version understands. */
export function parseDesignSnapshot(json: Json, publishedAt: string): PublishedDesign | null {
  const parsed = snapshotSchema.safeParse(json);
  if (!parsed.success) return null;
  const rooms = parsed.data.rooms.map((entry): PublishedRoom => {
    const room = { ...entry.room, updated_at: publishedAt };
    const doc = rowsToDocument(room, entry.walls as WallRow[], entry.openings as unknown as OpeningRow[], entry.obstacles as unknown as ObstacleRow[]);
    const furnitureRows = entry.furniture.map((f) => ({ ...f, updated_at: publishedAt })) as unknown as PlacedFurnitureRow[];
    const countertopRows = entry.countertops.map((c) => ({ ...c, updated_at: publishedAt })) as unknown as CountertopRow[];
    const { unreadable, ...layout } = rowsToLayout(doc.id, furnitureRows, countertopRows);
    // Read-only: there is nothing to place.
    layout.unplaced = [];
    layout.materialDefaults = readRoomMaterialDefaults(entry.room.material_defaults);
    return {
      doc,
      layout,
      unreadable,
      furniture: entry.furniture.map((f) => ({
        id: f.id,
        name: String(f.name ?? ""),
        widthMm: Number(f.width_mm ?? 0),
        heightMm: Number(f.height_mm ?? 0),
        depthMm: Number(f.depth_mm ?? 0),
        category: String(f.category ?? ""),
        cabinetType: String(f.cabinet_type ?? ""),
      })),
    };
  });
  return { rooms };
}

/** Material ids used by the published furniture and countertops (for the "selected materials" list). */
export function designMaterialIds(design: PublishedDesign): string[] {
  const ids = new Set<string>();
  for (const room of design.rooms) {
    for (const { cabinet } of room.layout.cabinets) {
      for (const value of Object.values(cabinet.config.materials)) if (typeof value === "string" && value) ids.add(value);
      if (cabinet.config.cabinetMaterial) ids.add(cabinet.config.cabinetMaterial);
    }
    for (const { countertop } of room.layout.countertops) if (countertop.materialId) ids.add(countertop.materialId);
    for (const id of Object.values(room.layout.materialDefaults ?? {})) if (id) ids.add(id);
  }
  return [...ids].sort();
}
