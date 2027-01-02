"use server";

import { revalidatePath } from "next/cache";

import { workshopBlockers, type Blocker } from "@/features/kitchen/blockers";
import { getProject } from "@/features/projects/queries/project-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { MANUFACTURING_LABELS } from "../labels";
import { ensureManufacturing } from "../queries/ensure";
import { manufacturingSettingsSchema, toEngineSettings } from "../schemas";

export type GenerateManufacturingResult = { ok: true; snapshotId: string } | { ok: false; error: string };

const E = MANUFACTURING_LABELS.errors;
const NOT_ALLOWED = E.notAllowed;

/**
 * Intentional regeneration with the saw settings: the current project data is calculated on the server and stored as a
 * new immutable snapshot, unless the newest one already holds exactly that. Earlier snapshots are kept.
 */
export async function generateManufacturingSnapshot(projectId: string, settingsInput: unknown): Promise<GenerateManufacturingResult> {
  const user = await getCurrentUser();
  if (!user?.isActive || !(user.roles.includes("admin") || user.roles.includes("employee"))) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { ok: false, error: E.unknownProject };
  const parsed = manufacturingSettingsSchema.safeParse(settingsInput);
  if (!parsed.success) return { ok: false, error: E.sawSettings };

  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project) return { ok: false, error: E.unknownProject };
  if (project.deleted_at) return { ok: false, error: E.archived };

  const made = await ensureManufacturing(supabase, project, toEngineSettings(parsed.data));
  if (!made.ok) return made;
  if (!made.snapshot) return { ok: false, error: E.saveFailed };

  revalidatePath(`/projects/${project.id}/manufacturing`);
  return { ok: true, snapshotId: made.snapshot.id };
}

export type WorkshopData = { ok: true; blockers: Blocker[]; empty: boolean } | { ok: false; error: string };

/** Makes sure the workshop data of the saved design exists and says what is still missing in it. */
export async function prepareWorkshopData(projectId: string): Promise<WorkshopData> {
  const user = await getCurrentUser();
  if (!user?.isActive || !user.roles.some((r) => r !== "client")) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { ok: false, error: E.unknownProject };
  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project || project.deleted_at) return { ok: false, error: E.unknownProject };

  const made = await ensureManufacturing(supabase, project);
  if (!made.ok) return made;
  return { ok: true, empty: !made.snapshot, blockers: made.snapshot ? workshopBlockers(made.snapshot.result.issues, made.materials) : [] };
}
