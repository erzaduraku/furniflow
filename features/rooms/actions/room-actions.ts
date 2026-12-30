"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { stepPath } from "@/features/kitchen/steps";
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

const NOT_ALLOWED = "Nuk ke leje t’i ndryshosh dhomat e këtij projekti.";

/** Server-side check; RLS (`can_edit_project`) enforces the per-project rule. */
async function activeStaff() {
  const user = await getCurrentUser();
  if (!user?.isActive) return null;
  return user.roles.includes("admin") || user.roles.includes("employee") ? user : null;
}

function saveError(error: PostgrestError): { error: string; conflict?: boolean } {
  switch (error.code) {
    case "40001":
      return { error: "Dhoma u ndryshua diku tjetër. Rifresko faqen për versionin e fundit.", conflict: true };
    case "42501":
      return { error: NOT_ALLOWED };
    case "P0002":
      return { error: "Kjo dhomë nuk ekziston më." };
    case "23514":
    case "23505":
    case "23503":
      return { error: "Plani i dhomës nuk është i vlefshëm. Kontrollo problemet e shënuara." };
    default:
      return { error: "Dhoma nuk u ruajt. Ndryshimet mbeten në këtë shfletues. Provo përsëri." };
  }
}

export async function createRoom(projectId: string, input: unknown): Promise<RoomActionResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { error: "Projekti nuk u gjet." };

  const parsed = createRoomSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<CreateRoomField, string>> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as CreateRoomField] ??= issue.message;
    return { error: "Korrigjo fushat e shënuara.", fieldErrors };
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
    return { error: error?.code === "42501" ? NOT_ALLOWED : "Dhoma nuk u krijua. Provo përsëri." };
  }

  revalidatePath(`/projects/${projectId}/rooms`);
  // A free outline is drawn in the room editor first; "Mobiliet" there goes on to the kitchen steps.
  if (values.roomType === "kitchen" && values.shape !== "polygon") redirect(stepPath(projectId, id, "dhoma"));
  redirect(`/projects/${projectId}/rooms/${id}${values.shape === "polygon" ? "?draw=1" : ""}`);
}

/** Saves the whole layout in one transaction. Invalid geometry is rejected before reaching the database. */
export async function saveRoomLayout(input: unknown): Promise<SaveRoomResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };

  const parsed = saveRoomInputSchema.safeParse(input);
  if (!parsed.success) return { error: "Të dhënat e dhomës nuk janë të vlefshme dhe nuk u ruajtën." };
  const { doc, expectedUpdatedAt } = parsed.data;

  const issues = validateRoom(doc);
  if (issues.length > 0) return { error: `Nuk u ruajt: ${issues[0].message}` };

  const supabase = await createClient();
  const { data, error } = await callRoomRpc(supabase, "save_room_layout", documentToSaveArgs(doc, expectedUpdatedAt));
  if (error || !data) return error ? saveError(error) : { error: "Dhoma nuk u ruajt." };

  revalidatePath(`/projects/${doc.projectId}/rooms`);
  return { updatedAt: data };
}
