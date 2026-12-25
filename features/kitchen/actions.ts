"use server";


import { validateRoom } from "@/features/rooms/calculations/validation";
import { wallsToJson } from "@/features/rooms/persistence";
import { callRoomRpc, getRoomDocument } from "@/features/rooms/queries/room-queries";
import { roomDocumentSchema } from "@/features/rooms/schemas/room-document";
import type { RoomDocument } from "@/features/rooms/types";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { WIZARD_LABELS as L } from "./labels";

export type CreateKitchenResult = { doc: RoomDocument; updatedAt: string } | { createdId: string } | { error: string };

/** First save of a kitchen drawn in step 1. Access is enforced by RLS (`can_edit_project`) inside `create_room`. */
export async function createKitchenRoom(input: unknown): Promise<CreateKitchenResult> {
  const user = await getCurrentUser();
  if (!user?.isActive || !(user.roles.includes("admin") || user.roles.includes("employee"))) return { error: L.errors.notAllowed };
  const parsed = roomDocumentSchema.safeParse(input);
  if (!parsed.success || validateRoom(parsed.data).length > 0) return { error: L.errors.invalid };
  const doc = parsed.data;

  const supabase = await createClient();
  const { data: id, error } = await callRoomRpc(supabase, "create_room", {
    p_project_id: doc.projectId,
    p_name: doc.name,
    p_room_type: "kitchen",
    p_ceiling_height_mm: doc.ceilingHeightMm,
    p_walls: wallsToJson(doc.walls),
  });
  if (error || !id) return { error: error?.code === "42501" ? L.errors.notAllowed : L.errors.failed };
  const room = await getRoomDocument(supabase, doc.projectId, id);
  // The room exists: a retry must not create a second one.
  if (!room) return { createdId: id };
  // No revalidation: it would re-render the page the user is typing on. The room lists are read on each visit.
  return room;
}

/** A layout save that changes the room's finishes also writes the room row; this is its new version (RLS applies). */
export async function kitchenRoomVersion(projectId: string, roomId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("rooms").select("updated_at").eq("id", roomId).eq("project_id", projectId).maybeSingle();
  return data?.updated_at ?? null;
}
