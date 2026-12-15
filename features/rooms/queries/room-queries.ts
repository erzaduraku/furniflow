import "server-only";

import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import { rowsToDocument, type documentToSaveArgs, type WallRow, type wallsToJson } from "../persistence";
import type { RoomDocument, RoomListItem, RoomType } from "../types";

type Client = SupabaseClient<Database>;

// All reads use the caller's session: RLS decides which rooms are visible.

/** Rooms of a project (not archived), in project order. */
export async function listRooms(supabase: Client, projectId: string): Promise<RoomListItem[]> {
  const { data, error } = await supabase
    .from("rooms")
    .select("id, name, room_type, ceiling_height_mm, updated_at, walls(count)")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error("Failed to load rooms", { cause: error });
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    roomType: r.room_type as RoomType,
    ceilingHeightMm: r.ceiling_height_mm,
    wallCount: r.walls[0]?.count ?? 0,
    updatedAt: r.updated_at,
  }));
}

/** A room with its walls, openings and obstacles, or null when missing / not visible. */
export async function getRoomDocument(
  supabase: Client,
  projectId: string,
  roomId: string,
): Promise<{ doc: RoomDocument; updatedAt: string } | null> {
  if (!uuidSchema.safeParse(roomId).success) return null;
  const { data: room, error } = await supabase
    .from("rooms")
    .select("id, project_id, name, room_type, ceiling_height_mm, updated_at")
    .eq("id", roomId)
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Failed to load room", { cause: error });
  if (!room) return null;

  const [walls, openings, obstacles] = await Promise.all([
    // `*` so the wall `name` column is read before the generated types include it.
    supabase.from("walls").select("*").eq("room_id", roomId).order("sequence"),
    supabase
      .from("room_openings")
      .select("id, wall_id, opening_type, offset_mm, width_mm, height_mm, sill_height_mm, swing, properties, walls!inner(room_id)")
      .eq("walls.room_id", roomId),
    supabase
      .from("room_obstacles")
      .select("id, wall_id, obstacle_type, label, x_mm, y_mm, z_mm, width_mm, depth_mm, height_mm, rotation_deg")
      .eq("room_id", roomId)
      .order("created_at"),
  ]);
  const failed = walls.error ?? openings.error ?? obstacles.error;
  if (failed) throw new Error("Failed to load room layout", { cause: failed });

  return {
    doc: rowsToDocument(room, (walls.data ?? []) as WallRow[], openings.data ?? [], obstacles.data ?? []),
    updatedAt: room.updated_at,
  };
}

// ---------------------------------------------------------------------------- RPCs
// Typed wrapper for the `room_builder` migration's functions, independent of the generated types.

type RoomRpcs = {
  save_room_layout: { Args: ReturnType<typeof documentToSaveArgs>; Returns: string };
  create_room: {
    Args: { p_project_id: string; p_name: string; p_room_type: string; p_ceiling_height_mm: number; p_walls: ReturnType<typeof wallsToJson> };
    Returns: string;
  };
};

type RpcClient = {
  rpc(fn: string, args: object): PromiseLike<{ data: unknown; error: PostgrestError | null }>;
};

export async function callRoomRpc<K extends keyof RoomRpcs>(
  supabase: Client,
  fn: K,
  args: RoomRpcs[K]["Args"],
): Promise<{ data: RoomRpcs[K]["Returns"] | null; error: PostgrestError | null }> {
  const { data, error } = await (supabase as unknown as RpcClient).rpc(fn, args);
  return { data: (data as RoomRpcs[K]["Returns"] | null) ?? null, error };
}
