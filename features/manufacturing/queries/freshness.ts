import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { manufacturingInputHash } from "@/engines/manufacturing";
import type { Database } from "@/types/database";

import { getSnapshot, loadManufacturingInput, type ManufacturingSnapshot } from "./manufacturing-queries";

export type SnapshotFreshness = {
  snapshot: ManufacturingSnapshot | null;
  /** The snapshot is the project's latest one. */
  isLatest: boolean;
  /** Today's project data (furniture, countertops, catalog, settings) hashes to the snapshot's input hash. */
  matchesCurrentData: boolean;
  /** Usable for a final quotation or a production order: latest, current and not blocked. */
  usable: boolean;
  reason: string | null;
};

/**
 * Whether a manufacturing snapshot (default: the latest) still describes the current project. Same rule as the
 * manufacturing page: outdated when it is not the latest snapshot or the current input hash differs.
 */
export async function getSnapshotFreshness(
  supabase: SupabaseClient<Database>,
  project: { id: string; name: string; code: string | null },
  snapshotId?: string | null,
): Promise<SnapshotFreshness> {
  const [latest, requested] = await Promise.all([
    getSnapshot(supabase, project.id),
    snapshotId ? getSnapshot(supabase, project.id, snapshotId) : Promise.resolve(null),
  ]);
  const snapshot = requested ? requested.snapshot : latest.snapshot;
  if (!snapshot) return { snapshot: null, isLatest: false, matchesCurrentData: false, usable: false, reason: "No manufacturing data has been generated for this project." };

  const { input } = await loadManufacturingInput(supabase, project, snapshot.result.settings);
  const isLatest = snapshot.id === latest.snapshot?.id;
  const matchesCurrentData = manufacturingInputHash(input) === snapshot.inputHash;
  const reason = !isLatest
    ? "A newer manufacturing result exists."
    : !matchesCurrentData
      ? "The design changed after the manufacturing data was generated. Regenerate it first."
      : snapshot.status === "blocked"
        ? "The manufacturing data has blocking errors."
        : null;
  return { snapshot, isLatest, matchesCurrentData, usable: reason === null, reason };
}
