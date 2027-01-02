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
  /** Latest and matching the design: enough for a quotation, whose blocked rows stay empty. */
  current: boolean;
  /** Usable for a production order: current and not blocked. */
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
  if (!snapshot) return { snapshot: null, isLatest: false, matchesCurrentData: false, current: false, usable: false, reason: "Për këtë projekt ende nuk janë krijuar të dhënat e prodhimit." };

  const { input } = await loadManufacturingInput(supabase, project, snapshot.result.settings);
  const isLatest = snapshot.id === latest.snapshot?.id;
  const matchesCurrentData = manufacturingInputHash(input) === snapshot.inputHash;
  const reason = !isLatest
    ? "Ka të dhëna prodhimi më të reja."
    : !matchesCurrentData
      ? "Dizajni ndryshoi pasi u krijuan të dhënat e prodhimit. Krijoji përsëri."
      : snapshot.status === "blocked"
        ? "Të dhënat e prodhimit kanë gabime që duhen rregulluar."
        : null;
  return { snapshot, isLatest, matchesCurrentData, current: isLatest && matchesCurrentData, usable: reason === null, reason };
}
