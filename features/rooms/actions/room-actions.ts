"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { validateRoom } from "../calculations/validation";
import { rectangleWalls } from "../calculations/walls";
import { documentToSaveArgs, wallsToJson } from "../persistence";
import { callRoomRpc } from "../queries/room-queries";
import { saveRoomInputSchema } from "../schemas/room-document";
import { createRoomSchema, type CreateRoomField } from "../schemas/room-forms";
import type { RoomActionResult, SaveRoomResult } from "../types";

const NOT_ALLOWED = "You do not have permission to edit rooms in this project.";

/** Server-side check; RLS (`can_edit_project`) enforces the per-project rule. */
async function activeStaff() {
  const user = await getCurrentUser();
  if (!user?.isActive) return null;
  return user.roles.includes("admin") || user.roles.includes("employee") ? user : null;
}

function saveError(error: PostgrestError): { error: string; conflict?: boolean } {
  switch (error.code) {
    case "40001":
      return { error: "This room was changed elsewhere. Reload the page to get the latest version.", conflict: true };
    case "42501":
      return { error: NOT_ALLOWED };
    case "P0002":
      return { error: "This room no longer exists." };
    case "23514":
    case "23505":
    case "23503":
      return { error: "The database rejected the layout as invalid. Check the highlighted problems." };
    default:
      return { error: "The room could not be saved. Your changes are kept in this browser; try again." };
  }
}

export async function createRoom(projectId: string, input: unknown): Promise<RoomActionResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { error: "Unknown project." };

  const parsed = createRoomSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<CreateRoomField, string>> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as CreateRoomField] ??= issue.message;
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  const values = parsed.data;
  const walls = rectangleWalls(values.widthMm, values.lengthMm, values.wallThicknessMm);

  const supabase = await createClient();
  const { data: id, error } = await callRoomRpc(supabase, "create_room", {
    p_project_id: projectId,
    p_name: values.name,
    p_room_type: values.roomType,
    p_ceiling_height_mm: values.ceilingHeightMm,
    p_walls: wallsToJson(walls),
  });
  if (error || !id) {
    return { error: error?.code === "42501" ? NOT_ALLOWED : "The room could not be created. Please try again." };
  }

  revalidatePath(`/projects/${projectId}/rooms`);
  redirect(`/projects/${projectId}/rooms/${id}${values.shape === "polygon" ? "?draw=1" : ""}`);
}

/** Saves the whole layout in one transaction. Invalid geometry is rejected before reaching the database. */
export async function saveRoomLayout(input: unknown): Promise<SaveRoomResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };

  const parsed = saveRoomInputSchema.safeParse(input);
  if (!parsed.success) return { error: "The room data is not valid and was not saved." };
  const { doc, expectedUpdatedAt } = parsed.data;

  const issues = validateRoom(doc);
  if (issues.length > 0) return { error: `Not saved: ${issues[0].message}` };

  const supabase = await createClient();
  const { data, error } = await callRoomRpc(supabase, "save_room_layout", documentToSaveArgs(doc, expectedUpdatedAt));
  if (error || !data) return error ? saveError(error) : { error: "The room could not be saved." };

  revalidatePath(`/projects/${doc.projectId}/rooms`);
  return { updatedAt: data };
}
