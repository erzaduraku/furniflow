import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);
const projects = vi.hoisted(() => ({ getProject: vi.fn(), getProjectPermissions: vi.fn() }));
vi.mock("@/features/projects/queries/project-queries", () => projects);

import { createDefaultConfig, ENGINE_VERSION } from "@/engines/cabinet";
import { DEFAULT_MANUFACTURING_SETTINGS, manufacturingInputHash, type ManufacturingResult } from "@/engines/manufacturing";
import { generateManufacturingSnapshot } from "@/features/manufacturing/actions/manufacturing-actions";
import { loadManufacturingInput } from "@/features/manufacturing/queries/manufacturing-queries";

const admin = { id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const client = { id: "c", email: "c@x.io", fullName: null, isActive: true, roles: ["client"] };
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const project = { id: PROJECT, name: "Kitchen", code: "P26-0001", deleted_at: null };

type TableData = Record<string, { data?: unknown; error?: { code: string } | null }>;

/** Supabase mock: every table has its own chainable builder resolving to `tables[name]`. */
function mockSupabase(tables: TableData) {
  const inserts: Record<string, unknown[]> = {};
  const from = vi.fn((table: string) => {
    const res = () => ({ data: tables[table]?.data ?? null, error: tables[table]?.error ?? null });
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order", "limit"]) chain[m] = vi.fn(() => chain);
    chain.insert = vi.fn((row: unknown) => {
      (inserts[table] ??= []).push(row);
      return chain;
    });
    chain.maybeSingle = vi.fn(async () => res());
    chain.single = vi.fn(async () => ({ data: { id: "snap-1" }, error: tables[table]?.error ?? null }));
    chain.then = (resolve: (v: unknown) => void) => resolve(res());
    return chain;
  });
  // The only function that writes: storing a snapshot. Its row counts as an insert.
  const rpc = async (name: string, args?: { p_row: unknown }) => {
    if (name !== "store_manufacturing_snapshot") return { data: null, error: null };
    (inserts.manufacturing_snapshots ??= []).push(args!.p_row);
    return { data: "snap-1", error: tables.manufacturing_snapshots?.error ?? null };
  };
  const supabase = { from, rpc };
  supabaseServer.createClient.mockResolvedValue(supabase);
  return { supabase, inserts };
}

function furnitureRow(width: number) {
  const config = { ...createDefaultConfig("base_double_door", ITEM), width };
  return { id: ITEM, name: "Sink run", config, engine_version: ENGINE_VERSION };
}

const tables = (width: number): TableData => ({
  furniture_items: { data: [furnitureRow(width)] },
  countertops: { data: [] },
  project_versions: { data: { version_number: 4 } },
  materials: {
    data: [{ id: "body", name: "White 18", product_code: "W18", category: "melamine", thickness_mm: "18.00", sheet_length_mm: 2800, sheet_width_mm: 2070, has_grain: false, waste_pct: "10" }],
  },
  hardware_items: { data: [{ id: "hinge", name: "Hinge", product_code: "H1", category: "hinge", unit: "pcs" }] },
  manufacturing_snapshots: {},
});

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
  projects.getProject.mockResolvedValue(project);
});

describe("generateManufacturingSnapshot", () => {
  it("rejects non-staff users and invalid settings", async () => {
    mockSupabase(tables(800));
    expect(await generateManufacturingSnapshot(PROJECT, { kerfMm: 4, trimMm: 10, edgeBandingAllowanceMm: 0 })).toMatchObject({ ok: true });
    expect(await generateManufacturingSnapshot(PROJECT, { kerfMm: 99, trimMm: 10, edgeBandingAllowanceMm: 0 })).toMatchObject({ ok: false });
    session.getCurrentUser.mockResolvedValue(client);
    expect(await generateManufacturingSnapshot(PROJECT, { kerfMm: 4, trimMm: 10, edgeBandingAllowanceMm: 0 })).toMatchObject({ ok: false, error: expect.stringMatching(/Nuk ke leje/) });
  });

  it("stores a new snapshot with project version, hash, versions and validation status", async () => {
    const { inserts } = mockSupabase(tables(800));
    const res = await generateManufacturingSnapshot(PROJECT, { kerfMm: 3, trimMm: 8, edgeBandingAllowanceMm: 20 });
    expect(res).toEqual({ ok: true, snapshotId: "snap-1" });
    const row = inserts.manufacturing_snapshots[0] as Record<string, unknown> & { result: ManufacturingResult };
    expect(row).toMatchObject({ project_id: PROJECT, project_version: 4, calculation_version: 1, engine_version: ENGINE_VERSION, status: "blocked" });
    expect(row.result.parts.every((p) => p.instanceId === ITEM)).toBe(true);
    expect(row.result.settings.cutting).toEqual({ kerfMm: 3, trimMm: 8 });
    // Default config has no materials selected: reported, not invented.
    expect(row.result.issues.some((i) => i.code === "material_missing")).toBe(true);
    expect(row.error_count).toBe(row.result.summary.errors);
  });

  it("reports a pending migration instead of failing silently", async () => {
    mockSupabase({ ...tables(800), manufacturing_snapshots: { error: { code: "PGRST205" } } });
    expect(await generateManufacturingSnapshot(PROJECT, { kerfMm: 4, trimMm: 10, edgeBandingAllowanceMm: 0 })).toMatchObject({ ok: false, error: expect.stringMatching(/migrimi/) });
  });
});

describe("manufacturing input from stored project data", () => {
  it("parses catalog rows and keeps preview finishes as incomplete materials", async () => {
    const { supabase } = mockSupabase(tables(800));
    const { input, catalogAvailable } = await loadManufacturingInput(supabase as never, project, DEFAULT_MANUFACTURING_SETTINGS);
    expect(catalogAvailable).toBe(true);
    expect(input.project.version).toBe(4);
    expect(input.catalog.materials.find((m) => m.id === "body")).toMatchObject({ thicknessMm: 18, sheet: { length: 2800, width: 2070 }, wastePct: 10, source: "database" });
    expect(input.catalog.materials.find((m) => m.id === "preview:white")?.source).toBe("preview");
  });

  it("works without the catalog tables (migration not applied)", async () => {
    const { supabase } = mockSupabase({ ...tables(800), materials: { error: { code: "PGRST205" } }, hardware_items: { error: { code: "PGRST205" } } });
    const { catalogAvailable, input } = await loadManufacturingInput(supabase as never, project, DEFAULT_MANUFACTURING_SETTINGS);
    expect(catalogAvailable).toBe(false);
    expect(input.catalog.materials.every((m) => m.source === "preview")).toBe(true);
  });

  it("a changed cabinet dimension makes the stored snapshot outdated", async () => {
    const before = await loadManufacturingInput(mockSupabase(tables(800)).supabase as never, project, DEFAULT_MANUFACTURING_SETTINGS);
    const same = await loadManufacturingInput(mockSupabase(tables(800)).supabase as never, project, DEFAULT_MANUFACTURING_SETTINGS);
    const after = await loadManufacturingInput(mockSupabase(tables(900)).supabase as never, project, DEFAULT_MANUFACTURING_SETTINGS);
    expect(manufacturingInputHash(same.input)).toBe(manufacturingInputHash(before.input));
    expect(manufacturingInputHash(after.input)).not.toBe(manufacturingInputHash(before.input));
  });
});
