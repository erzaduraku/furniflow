import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_MANUFACTURING_SETTINGS, manufacturingInputHash } from "@/engines/manufacturing";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import type { CurrentUser } from "@/lib/auth/session";
import type { Database } from "@/types/database";

import { getSnapshot, loadManufacturingInput } from "./manufacturing-queries";

/**
 * Everything a manufacturing view needs. A snapshot is current only when it is the latest one and its input hash equals
 * the hash of today's project data (same calculation/engine versions and settings); otherwise it is shown as outdated.
 */
export async function loadManufacturingView(supabase: SupabaseClient<Database>, user: CurrentUser, projectId: string, snapshotId: string | null) {
  const project = await getProject(supabase, projectId);
  if (!project) return null;

  const [permissions, latest, requested] = await Promise.all([
    getProjectPermissions(supabase, user, project.id),
    getSnapshot(supabase, project.id),
    snapshotId ? getSnapshot(supabase, project.id, snapshotId) : Promise.resolve(null),
  ]);
  const snapshot = requested ? requested.snapshot : latest.snapshot;
  const settings = latest.snapshot?.result.settings ?? DEFAULT_MANUFACTURING_SETTINGS;
  const { input, catalogAvailable } = await loadManufacturingInput(supabase, project, settings);
  const currentHash = manufacturingInputHash(input);

  const isLatest = !!snapshot && snapshot.id === latest.snapshot?.id;
  return {
    project,
    canEdit: permissions.canEdit && !project.deleted_at,
    tableMissing: latest.tableMissing,
    catalogAvailable,
    snapshot,
    snapshotNotFound: !!snapshotId && !requested?.snapshot,
    isLatest,
    outdated: !!snapshot && (!isLatest || snapshot.inputHash !== currentHash),
    settings,
    furnitureCount: input.cabinets.length + input.countertops.length,
  };
}
