"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createDefaultConfig, createPresetConfig, generateCabinet } from "@/engines/cabinet";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Json } from "@/types/database";

import { cabinetToRow } from "../persistence";
import { furnitureTable } from "../queries/furniture-queries";
import { createFurnitureSchema, saveFurnitureSchema } from "../schemas";
import type { FurnitureActionResult, SaveFurnitureResult } from "../types";

const NOT_ALLOWED = "You do not have permission to edit furniture in this project.";

/** Server-side check; RLS (`can_edit_project`) enforces the per-project rule. */
async function activeStaff() {
  const user = await getCurrentUser();
  if (!user?.isActive) return null;
  return user.roles.includes("admin") || user.roles.includes("employee") ? user : null;
}

function rowFor(cabinet: Parameters<typeof cabinetToRow>[0]) {
  const row = cabinetToRow(cabinet);
  return { ...row, config: row.config as unknown as NonNullable<Json>, components: row.components as unknown as NonNullable<Json> };
}

export async function createFurnitureItem(projectId: string, input: unknown): Promise<FurnitureActionResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { error: "Unknown project." };

  const parsed = createFurnitureSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<"name" | "type", string>> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] === "name" ? "name" : "type"] ??= issue.message;
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }

  const id = crypto.randomUUID();
  const { type, preset } = parsed.data;
  const config = preset ? createPresetConfig(preset, id) : type ? createDefaultConfig(type, id) : null;
  if (!config) return { error: "Please correct the highlighted fields.", fieldErrors: { type: "Choose a cabinet type." } };
  const result = generateCabinet(config);
  if (!result.ok) return { error: "The default configuration of this cabinet type is invalid." };

  const supabase = await createClient();
  const { error } = await furnitureTable(supabase).insert({ id, project_id: projectId, name: parsed.data.name, ...rowFor(result.cabinet) });
  if (error) return { error: error.code === "42501" ? NOT_ALLOWED : "The cabinet could not be created. Please try again." };

  revalidatePath(`/projects/${projectId}/furniture`);
  redirect(`/projects/${projectId}/furniture/${id}`);
}

/**
 * Regenerates the cabinet on the server from the submitted configuration and stores configuration plus component
 * snapshot. Invalid configurations are never stored; a stale `updated_at` is reported as a conflict.
 */
export async function saveFurnitureItem(input: unknown): Promise<SaveFurnitureResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };
  const parsed = saveFurnitureSchema.safeParse(input);
  if (!parsed.success) return { error: "The cabinet data is not valid and was not saved." };
  const { id, projectId, name, config, expectedUpdatedAt } = parsed.data;

  const result = generateCabinet(config);
  if (!result.ok) return { error: "Not saved: the configuration is invalid.", issues: result.errors.map(({ path, message }) => ({ path, message })) };
  if (result.cabinet.id !== id) return { error: "The configuration belongs to another cabinet." };

  const supabase = await createClient();
  const { data, error } = await furnitureTable(supabase)
    .update({ name, ...rowFor(result.cabinet) })
    .eq("id", id)
    .eq("project_id", projectId)
    .eq("updated_at", expectedUpdatedAt)
    .select("updated_at")
    .maybeSingle();
  if (error) return { error: error.code === "42501" ? NOT_ALLOWED : "The cabinet could not be saved. Please try again." };
  if (!data) return { error: "This cabinet was changed or removed elsewhere. Reload the page to get the latest version.", conflict: true };

  revalidatePath(`/projects/${projectId}/furniture`);
  return { updatedAt: data.updated_at };
}

export async function deleteFurnitureItem(projectId: string, id: string): Promise<FurnitureActionResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success || !uuidSchema.safeParse(id).success) return { error: "Unknown cabinet." };

  const supabase = await createClient();
  const { error, count } = await furnitureTable(supabase).delete({ count: "exact" }).eq("id", id).eq("project_id", projectId);
  if (error) return { error: error.code === "42501" ? NOT_ALLOWED : "The cabinet could not be deleted." };
  if (!count) return { error: NOT_ALLOWED };

  revalidatePath(`/projects/${projectId}/furniture`);
  redirect(`/projects/${projectId}/furniture`);
}
