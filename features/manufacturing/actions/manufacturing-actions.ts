"use server";

import { revalidatePath } from "next/cache";

import { generateManufacturing } from "@/engines/manufacturing";
import { getProject } from "@/features/projects/queries/project-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Json } from "@/types/database";

import { insertSnapshot, loadManufacturingInput } from "../queries/manufacturing-queries";
import { manufacturingSettingsSchema, toEngineSettings } from "../schemas";

export type GenerateManufacturingResult = { ok: true; snapshotId: string } | { ok: false; error: string };

const NOT_ALLOWED = "You do not have permission to generate manufacturing data for this project.";

/**
 * Intentional regeneration: loads the current project data with the caller's session, runs the deterministic
 * manufacturing engine on the server and stores the result as a new immutable snapshot. Earlier snapshots are kept.
 */
export async function generateManufacturingSnapshot(projectId: string, settingsInput: unknown): Promise<GenerateManufacturingResult> {
  const user = await getCurrentUser();
  if (!user?.isActive || !(user.roles.includes("admin") || user.roles.includes("employee"))) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { ok: false, error: "Unknown project." };
  const parsed = manufacturingSettingsSchema.safeParse(settingsInput);
  if (!parsed.success) return { ok: false, error: "Please correct the saw settings." };

  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project) return { ok: false, error: "Unknown project." };
  if (project.deleted_at) return { ok: false, error: "The project is archived." };

  const { input } = await loadManufacturingInput(supabase, project, toEngineSettings(parsed.data));
  const result = generateManufacturing(input);

  const { data, error } = await insertSnapshot(supabase, {
    project_id: project.id,
    project_version: result.project.version,
    input_hash: result.inputHash,
    calculation_version: result.calculationVersion,
    engine_version: result.engineVersion,
    status: result.status,
    error_count: result.summary.errors,
    warning_count: result.summary.warnings,
    settings: result.settings as unknown as NonNullable<Json>,
    result: result as unknown as NonNullable<Json>,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, error: NOT_ALLOWED };
    if (error.code === "PGRST205" || error.code === "42P01") return { ok: false, error: "Manufacturing storage is not set up yet (database migration pending)." };
    return { ok: false, error: "The manufacturing result could not be saved. Please try again." };
  }

  revalidatePath(`/projects/${project.id}/manufacturing`);
  return { ok: true, snapshotId: data.id };
}
