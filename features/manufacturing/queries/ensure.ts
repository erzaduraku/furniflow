import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_MANUFACTURING_SETTINGS, generateManufacturing, manufacturingInputHash, type ManufacturingCatalog, type ManufacturingSettings } from "@/engines/manufacturing";
import { untyped } from "@/features/hardware/queries";
import type { Database } from "@/types/database";

import { MANUFACTURING_LABELS } from "../labels";
import { getSnapshot, loadManufacturingInput, type ManufacturingSnapshot } from "./manufacturing-queries";

const E = MANUFACTURING_LABELS.errors;

export type Ensured =
  /** `snapshot` is null while the project has no cabinets: nothing is stored for an empty kitchen. */
  | { ok: true; snapshot: ManufacturingSnapshot | null; materials: ManufacturingCatalog["materials"] }
  | { ok: false; error: string };

/**
 * The workshop data of today's design. The newest snapshot is returned when it still matches; otherwise it is calculated
 * and stored once (the database drops a second copy when two people ask at the same time). `sawSettings` is the explicit
 * regeneration of the manufacturing page; without it the settings of the last calculation are used, else the defaults.
 */
export async function ensureManufacturing(
  supabase: SupabaseClient<Database>,
  project: { id: string; name: string; code: string | null },
  sawSettings?: ManufacturingSettings,
): Promise<Ensured> {
  const { snapshot: latest, tableMissing } = await getSnapshot(supabase, project.id);
  if (tableMissing) return { ok: false, error: E.notSetUp };
  const { input } = await loadManufacturingInput(supabase, project, sawSettings ?? latest?.result.settings ?? DEFAULT_MANUFACTURING_SETTINGS);
  const { materials } = input.catalog;
  if (latest && latest.inputHash === manufacturingInputHash(input)) return { ok: true, snapshot: latest, materials };
  if (!sawSettings && input.cabinets.length === 0 && input.countertops.length === 0) return { ok: true, snapshot: null, materials };

  const result = generateManufacturing(input);
  const { data, error } = await untyped(supabase).rpc("store_manufacturing_snapshot", {
    p_row: {
      project_id: project.id,
      project_version: result.project.version,
      input_hash: result.inputHash,
      calculation_version: result.calculationVersion,
      engine_version: result.engineVersion,
      status: result.status,
      error_count: result.summary.errors,
      warning_count: result.summary.warnings,
      settings: result.settings,
      result,
    },
  });
  if (error) {
    if (error.code === "42501") return { ok: false, error: E.notAllowed };
    // PGRST202: the function's migration has not been applied.
    if (error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42P01") return { ok: false, error: E.notSetUp };
    return { ok: false, error: E.saveFailed };
  }
  // Built from what was just stored, so the large result is not read back.
  const snapshot: ManufacturingSnapshot = {
    id: data as string,
    projectId: project.id,
    projectVersion: result.project.version,
    inputHash: result.inputHash,
    calculationVersion: result.calculationVersion,
    engineVersion: result.engineVersion,
    status: result.status,
    createdAt: new Date().toISOString(),
    result,
  };
  return { ok: true, snapshot, materials };
}
