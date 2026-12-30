import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { cabinetConfigSchema, generateCabinet, type CabinetTypeId, type RoomMaterialDefaults } from "@/engines/cabinet";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import { readRoomMaterialDefaults } from "../materials/validity";
import { countertopToRpcRow, placedCabinetToRpcRow, roomObjectToRpcRow, rowsToLayout } from "../layout/persistence";
import type { FurnitureItem, FurnitureListItem } from "../types";

type Client = SupabaseClient<Database>;

export function furnitureTable(supabase: Client) {
  return supabase.from("furniture_items");
}

// All reads use the caller's session: RLS decides which items are visible.

/** Cabinets in these rooms; filler strips alone are not a kitchen. */
export async function countCabinets(supabase: Client, roomIds: string[]): Promise<number> {
  const { count, error } = await furnitureTable(supabase).select("id", { count: "exact", head: true }).in("room_id", roomIds).not("cabinet_type", "like", "%filler");
  if (error) throw new Error("Failed to count the cabinets", { cause: error });
  return count ?? 0;
}

export async function listFurniture(supabase: Client, projectId: string): Promise<FurnitureListItem[]> {
  const { data, error } = await furnitureTable(supabase)
    .select("id, name, category, cabinet_type, width_mm, height_mm, depth_mm, components, updated_at")
    .eq("project_id", projectId)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error("Failed to load furniture", { cause: error });
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category as FurnitureListItem["category"],
    cabinetType: r.cabinet_type as CabinetTypeId,
    widthMm: r.width_mm,
    heightMm: r.height_mm,
    depthMm: r.depth_mm,
    partCount: Array.isArray(r.components) ? r.components.length : 0,
    updatedAt: r.updated_at,
  }));
}

export async function getFurnitureItem(supabase: Client, projectId: string, id: string): Promise<FurnitureItem | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const { data, error } = await furnitureTable(supabase)
    .select("id, project_id, room_id, name, config, engine_version, updated_at")
    .eq("project_id", projectId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Failed to load the cabinet", { cause: error });
  if (!data) return null;

  const parsed = cabinetConfigSchema.safeParse(data.config);
  if (!parsed.success) throw new Error("Stored cabinet configuration is not readable");
  return {
    id: data.id,
    projectId: data.project_id,
    roomId: data.room_id,
    name: data.name,
    config: parsed.data,
    configValid: generateCabinet(parsed.data).ok,
    engineVersion: data.engine_version,
    updatedAt: data.updated_at,
  };
}

// ---------------------------------------------------------------------------- placement editor

/** This room's placed cabinets, countertops and fixed objects plus the project's cabinets that are not placed yet. */
export async function getRoomFurnitureLayout(supabase: Client, projectId: string, roomId: string) {
  const [furniture, countertops, objects, room] = await Promise.all([
    furnitureTable(supabase).select("*").eq("project_id", projectId).order("sort_order").order("created_at"),
    supabase.from("countertops").select("*").eq("project_id", projectId).eq("room_id", roomId).order("sort_order"),
    supabase.from("room_objects").select("*").eq("project_id", projectId).eq("room_id", roomId).order("sort_order"),
    supabase.from("rooms").select("material_defaults").eq("project_id", projectId).eq("id", roomId).maybeSingle(),
  ]);
  const failed = furniture.error ?? countertops.error ?? objects.error ?? room.error;
  if (failed) throw new Error("Failed to load the furniture layout", { cause: failed });
  return {
    ...rowsToLayout(roomId, furniture.data ?? [], countertops.data ?? [], objects.data ?? []),
    materialDefaults: readRoomMaterialDefaults(room.data?.material_defaults),
  };
}

export type SaveLayoutRpcArgs = {
  p_project_id: string;
  p_room_id: string;
  p_cabinets: ReturnType<typeof placedCabinetToRpcRow>[];
  p_countertops: ReturnType<typeof countertopToRpcRow>[];
  p_objects: ReturnType<typeof roomObjectToRpcRow>[];
  p_deleted_cabinet_ids: string[];
  p_deleted_countertop_ids: string[];
  p_deleted_object_ids: string[];
  /** Room defaults; null = unchanged (the room row is not touched). */
  p_material_defaults: RoomMaterialDefaults | null;
};

/** Cabinets, countertops and fixed objects of one room in one transaction (`save_room_layout`). */
export async function callSaveLayoutRpc(supabase: Client, args: SaveLayoutRpcArgs) {
  const { data, error } = await supabase.rpc("save_room_layout", args);
  return { data: (data as { cabinets: Record<string, string>; countertops: Record<string, string>; objects: Record<string, string> } | null) ?? null, error };
}
