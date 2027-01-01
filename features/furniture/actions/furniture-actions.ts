"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createDefaultConfig, createPresetConfig, generateCabinet } from "@/engines/cabinet";
import { loadHardwareRules } from "@/features/hardware/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { withNewCabinetDefaults } from "@/lib/kitchen/new-cabinets";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Json } from "@/types/database";

import { issueText } from "../engine-text";
import { EDITOR_LABELS } from "../labels";
import { cabinetToRow } from "../persistence";
import { furnitureTable } from "../queries/furniture-queries";
import { createFurnitureSchema, saveFurnitureSchema } from "../schemas";
import type { FurnitureActionResult, SaveFurnitureResult } from "../types";

const NOT_ALLOWED = EDITOR_LABELS.notAllowed;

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
  if (!uuidSchema.safeParse(projectId).success) return { error: "Projekt i panjohur." };

  const parsed = createFurnitureSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<"name" | "type", string>> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] === "name" ? "name" : "type"] ??= issue.message;
    return { error: "Korrigjo fushat e shënuara.", fieldErrors };
  }

  const id = crypto.randomUUID();
  const { type, preset } = parsed.data;
  const config = preset ? createPresetConfig(preset, id) : type ? createDefaultConfig(type, id) : null;
  if (!config) return { error: "Korrigjo fushat e shënuara.", fieldErrors: { type: "Zgjidh llojin e kutisë." } };
  const supabase = await createClient();
  const result = generateCabinet(withNewCabinetDefaults(config, (await loadHardwareRules(supabase)).newCabinets));
  if (!result.ok) return { error: "Konfigurimi standard i këtij lloji kutie nuk është i vlefshëm." };

  const { error } = await furnitureTable(supabase).insert({ id, project_id: projectId, name: parsed.data.name, ...rowFor(result.cabinet) });
  if (error) return { error: error.code === "42501" ? NOT_ALLOWED : "Kutia nuk u krijua. Provo përsëri." };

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
  if (!parsed.success) return { error: "Të dhënat e kutisë nuk janë të vlefshme dhe nuk u ruajtën." };
  const { id, projectId, name, config, expectedUpdatedAt } = parsed.data;

  const result = generateCabinet(config);
  if (!result.ok) return { error: "Nuk u ruajt: konfigurimi nuk është i vlefshëm.", issues: result.errors.map((e) => ({ path: e.path, message: issueText(e) })) };
  if (result.cabinet.id !== id) return { error: "Konfigurimi i përket një kutie tjetër." };

  const supabase = await createClient();
  const { data, error } = await furnitureTable(supabase)
    .update({ name, ...rowFor(result.cabinet) })
    .eq("id", id)
    .eq("project_id", projectId)
    .eq("updated_at", expectedUpdatedAt)
    .select("updated_at")
    .maybeSingle();
  if (error) return { error: error.code === "42501" ? NOT_ALLOWED : "Kutia nuk u ruajt. Provo përsëri." };
  if (!data) return { error: "Kjo kuti u ndryshua ose u fshi diku tjetër. Ringarko faqen për gjendjen e fundit.", conflict: true };

  revalidatePath(`/projects/${projectId}/furniture`);
  return { updatedAt: data.updated_at };
}

export async function deleteFurnitureItem(projectId: string, id: string): Promise<FurnitureActionResult> {
  if (!(await activeStaff())) return { error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success || !uuidSchema.safeParse(id).success) return { error: "Kuti e panjohur." };

  const supabase = await createClient();
  const { error, count } = await furnitureTable(supabase).delete({ count: "exact" }).eq("id", id).eq("project_id", projectId);
  if (error) return { error: error.code === "42501" ? NOT_ALLOWED : "Kutia nuk u fshi." };
  if (!count) return { error: NOT_ALLOWED };

  revalidatePath(`/projects/${projectId}/furniture`);
  redirect(`/projects/${projectId}/furniture`);
}
