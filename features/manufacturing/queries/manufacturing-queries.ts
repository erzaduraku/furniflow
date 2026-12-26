import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type {
  CabinetSource,
  CountertopSource,
  ManufacturingCatalog,
  ManufacturingInput,
  ManufacturingMaterial,
  ManufacturingResult,
  ManufacturingSettings,
} from "@/engines/manufacturing";
import type { RoomMaterialDefaults } from "@/engines/cabinet";
import { readRoomMaterialDefaults } from "@/features/furniture/materials/validity";
import { loadActivePriceList, loadHardwareRules } from "@/features/hardware/queries";
import type { readHardwareRules } from "@/lib/hardware/rules";
import { PREVIEW_MATERIALS } from "@/features/furniture/preview-materials";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

/*
 * Reads for the manufacturing module. All queries use the caller's session (RLS applies). Catalog rows and snapshot
 * results are still parsed with Zod (check-constrained text columns, JSONB result).
 */

/** Missing table (migration not applied yet): PostgREST schema-cache miss or undefined table. */
const isMissingTable = (code: string | undefined) => code === "PGRST205" || code === "42P01";

const materialRow = z.object({
  id: z.string(),
  name: z.string(),
  product_code: z.string().nullable(),
  category: z.enum(["melamine", "mdf", "hdf", "plywood", "solid_wood", "worktop", "edge_banding", "other"]),
  thickness_mm: z.coerce.number().nullable(),
  sheet_length_mm: z.number().int().nullable(),
  sheet_width_mm: z.number().int().nullable(),
  has_grain: z.boolean(),
  waste_pct: z.coerce.number().nullable(),
});

const hardwareRow = z.object({
  id: z.string(),
  name: z.string(),
  product_code: z.string().nullable(),
  category: z.enum(["hinge", "runner", "handle", "legs", "lift", "pullout", "connector", "screw", "shelf_support", "other"]),
  unit: z.enum(["pcs", "pair", "set"]),
});

export type CatalogState = { catalog: ManufacturingCatalog; available: boolean };

/**
 * Database materials plus the preview finishes the editor offers (as `source: "preview"` without manufacturing data, so
 * validation can name them instead of calling them unknown). A database row with the same id wins.
 */
export async function loadManufacturingCatalog(supabase: Client): Promise<CatalogState> {
  const db = supabase;
  const [m, h] = await Promise.all([
    db.from("materials").select("id, name, product_code, category, thickness_mm, sheet_length_mm, sheet_width_mm, has_grain, waste_pct").eq("is_active", true).order("id"),
    db.from("hardware_items").select("id, name, product_code, category, unit").eq("is_active", true).order("id"),
  ]);
  const missing = isMissingTable(m.error?.code) || isMissingTable(h.error?.code);
  if (!missing && (m.error || h.error)) throw new Error("Failed to load the material catalog", { cause: m.error ?? h.error });

  const materials: ManufacturingMaterial[] = missing
    ? []
    : z.array(materialRow).parse(m.data ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        productCode: r.product_code,
        category: r.category,
        thicknessMm: r.thickness_mm,
        sheet: r.sheet_length_mm && r.sheet_width_mm ? { length: r.sheet_length_mm, width: r.sheet_width_mm } : null,
        hasGrain: r.has_grain,
        wastePct: r.waste_pct,
        source: "database",
      }));
  const known = new Set(materials.map((x) => x.id));
  for (const p of PREVIEW_MATERIALS)
    if (!known.has(p.id))
      materials.push({ id: p.id, name: p.name, productCode: null, category: "other", thicknessMm: p.thicknessMm ?? null, sheet: null, hasGrain: false, wastePct: null, source: "preview" });

  const hardware = missing
    ? []
    : z.array(hardwareRow).parse(h.data ?? []).map((r) => ({ id: r.id, name: r.name, productCode: r.product_code, category: r.category, unit: r.unit }));

  return { catalog: { materials: materials.sort((a, b) => (a.id < b.id ? -1 : 1)), hardware }, available: !missing };
}

export async function loadManufacturingInput(
  supabase: Client,
  project: { id: string; name: string; code: string | null },
  settings: ManufacturingSettings,
): Promise<{ input: ManufacturingInput; catalogAvailable: boolean }> {
  const [items, tops, version, catalog, rooms, priceList] = await Promise.all([
    supabase.from("furniture_items").select("id, name, config, engine_version, room_id").eq("project_id", project.id),
    supabase
      .from("countertops")
      .select("id, name, length_mm, depth_mm, thickness_mm, overhang_front_mm, overhang_back_mm, overhang_left_mm, overhang_right_mm, material_id, room_id")
      .eq("project_id", project.id),
    supabase.from("project_versions").select("version_number").eq("project_id", project.id).order("version_number", { ascending: false }).limit(1).maybeSingle(),
    loadManufacturingCatalog(supabase),
    supabase.from("rooms").select("id, material_defaults").eq("project_id", project.id),
    loadActivePriceList(supabase),
  ]);
  const failed = items.error ?? tops.error ?? version.error ?? rooms.error;
  if (failed) throw new Error("Failed to load the project's furniture", { cause: failed });

  // Room defaults are the third level of resolveMaterial; rooms without any add nothing (input hash unchanged).
  const roomDefaults = new Map<string, RoomMaterialDefaults>();
  for (const room of rooms.data ?? []) {
    const defaults = readRoomMaterialDefaults(room.material_defaults);
    if (Object.keys(defaults).length > 0) roomDefaults.set(room.id, defaults);
  }
  const roomMaterials = (roomId: string | null) => {
    const defaults = roomId ? roomDefaults.get(roomId) : undefined;
    return defaults ? { roomMaterials: defaults } : {};
  };
  const cabinets: CabinetSource[] = (items.data ?? []).map((r) => ({
    instanceId: r.id,
    name: r.name,
    config: r.config,
    engineVersion: r.engine_version,
    ...roomMaterials(r.room_id),
  }));
  const countertops: CountertopSource[] = (tops.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    lengthMm: r.length_mm,
    depthMm: r.depth_mm,
    thicknessMm: r.thickness_mm,
    overhang: { front: r.overhang_front_mm, back: r.overhang_back_mm, left: r.overhang_left_mm, right: r.overhang_right_mm },
    materialId: r.material_id,
    ...roomMaterials(r.room_id),
  }));

  return {
    input: {
      project: { id: project.id, name: project.name, code: project.code, version: version.data?.version_number ?? null },
      cabinets,
      countertops,
      catalog: catalog.catalog,
      settings: withHardwareRules(settings, await loadHardwareRules(supabase), !!priceList),
      ...(priceList ? { priceList: priceList.items } : {}),
    },
    catalogAvailable: catalog.available,
  };
}

/** Workshop rules over the engine settings; the choosing rules and hinges matter only with a supplier list. */
export function withHardwareRules(settings: ManufacturingSettings, rules: ReturnType<typeof readHardwareRules>, listed = true): ManufacturingSettings {
  const fillers = rules.fillers ? { fillerScrews: { quantity: rules.fillers.screws } } : {};
  if (!listed) return rules.fillers ? { ...settings, hardware: { ...settings.hardware, ...fillers } } : settings;
  return { ...settings, hardware: { ...settings.hardware, ...(rules.hinges ? { hinges: rules.hinges } : {}), choice: rules.choice, ...fillers } };
}

// ---------------------------------------------------------------------------- snapshots

const snapshotRow = z.object({
  id: z.string(),
  project_id: z.string(),
  project_version: z.number().nullable(),
  input_hash: z.string(),
  calculation_version: z.number(),
  engine_version: z.number(),
  status: z.enum(["blocked", "review", "ready"]),
  created_at: z.string(),
  result: z.custom<ManufacturingResult>((v) => typeof v === "object" && v !== null && "cuttingPlans" in v),
});

export type ManufacturingSnapshot = {
  id: string;
  projectId: string;
  projectVersion: number | null;
  inputHash: string;
  calculationVersion: number;
  engineVersion: number;
  status: ManufacturingResult["status"];
  createdAt: string;
  result: ManufacturingResult;
};

const toSnapshot = (r: z.infer<typeof snapshotRow>): ManufacturingSnapshot => ({
  id: r.id,
  projectId: r.project_id,
  projectVersion: r.project_version,
  inputHash: r.input_hash,
  calculationVersion: r.calculation_version,
  engineVersion: r.engine_version,
  status: r.status,
  createdAt: r.created_at,
  result: r.result,
});

const SNAPSHOT_COLUMNS = "id, project_id, project_version, input_hash, calculation_version, engine_version, status, created_at, result";

/** Latest snapshot, or a specific one. `tableMissing` = the migration has not been applied yet. */
export async function getSnapshot(supabase: Client, projectId: string, snapshotId?: string | null) {
  let q = supabase.from("manufacturing_snapshots").select(SNAPSHOT_COLUMNS).eq("project_id", projectId);
  if (snapshotId) {
    if (!uuidSchema.safeParse(snapshotId).success) return { snapshot: null, tableMissing: false };
    q = q.eq("id", snapshotId);
  }
  const { data, error } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    if (isMissingTable(error.code)) return { snapshot: null, tableMissing: true };
    throw new Error("Failed to load the manufacturing result", { cause: error });
  }
  return { snapshot: data ? toSnapshot(snapshotRow.parse(data)) : null, tableMissing: false };
}

export async function listSnapshots(supabase: Client, projectId: string) {
  const { data, error } = await supabase
    .from("manufacturing_snapshots")
    .select("id, created_at, status, project_version, calculation_version, error_count, warning_count")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return [];
  return z
    .array(z.object({ id: z.string(), created_at: z.string(), status: z.string(), project_version: z.number().nullable(), calculation_version: z.number(), error_count: z.number(), warning_count: z.number() }))
    .parse(data ?? []);
}

export function insertSnapshot(supabase: Client, row: Database["public"]["Tables"]["manufacturing_snapshots"]["Insert"]) {
  return supabase.from("manufacturing_snapshots").insert(row).select("id").single();
}
