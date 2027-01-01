import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);

import { createDefaultConfig, generateCabinet } from "@/engines/cabinet";
import { createFurnitureItem, saveFurnitureItem } from "@/features/furniture/actions/furniture-actions";
import { cabinetToRow } from "@/features/furniture/persistence";

const admin = { id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const client = { id: "c", email: "c@x.io", fullName: null, isActive: true, roles: ["client"] };
const PROJECT = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";

/** Chainable query builder mock; `result` is what the chain resolves to. */
function mockTable(result: { data?: unknown; error?: unknown; count?: number }, rules: unknown = null) {
  const calls: Record<string, unknown[][]> = {};
  const chain: Record<string, unknown> = {};
  for (const m of ["insert", "update", "delete", "eq", "select"]) {
    chain[m] = vi.fn((...args: unknown[]) => {
      (calls[m] ??= []).push(args);
      return chain;
    });
  }
  chain.maybeSingle = vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null }));
  chain.then = (resolve: (v: unknown) => void) => resolve({ data: result.data ?? null, error: result.error ?? null, count: result.count });
  supabaseServer.createClient.mockResolvedValue({ from: vi.fn(() => chain), rpc: vi.fn(async () => ({ data: rules, error: null })) });
  return calls;
}

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
});

describe("furniture persistence", () => {
  it("maps a generated cabinet to row columns", () => {
    const result = generateCabinet(createDefaultConfig("base_drawer", ITEM));
    if (!result.ok) throw new Error("invalid");
    const row = cabinetToRow(result.cabinet);
    expect(row).toMatchObject({ category: "base", cabinet_type: "base_drawer", width_mm: 600, height_mm: 870, depth_mm: 560, engine_version: 1 });
    expect(row.components).toHaveLength(result.cabinet.parts.length);
  });

  it("creates a cabinet from the type defaults and opens the configurator", async () => {
    const calls = mockTable({});
    await expect(createFurnitureItem(PROJECT, { name: "Drawers", type: "base_drawer" })).rejects.toThrow(/redirect:\/projects\/.+\/furniture\//);
    const inserted = calls.insert[0][0] as Record<string, unknown>;
    expect(inserted).toMatchObject({ project_id: PROJECT, name: "Drawers", cabinet_type: "base_drawer", category: "base" });
    expect((inserted.config as { id: string }).id).toBe(inserted.id);
  });

  it("creates a cabinet from a workshop preset with the workshop construction", async () => {
    const calls = mockTable({});
    await expect(createFurnitureItem(PROJECT, { name: "Kendi", preset: "kendi-120" })).rejects.toThrow(/redirect:\/projects\/.+\/furniture\//);
    const inserted = calls.insert[0][0] as Record<string, unknown>;
    expect(inserted).toMatchObject({ project_id: PROJECT, name: "Kendi", cabinet_type: "base_corner", category: "base" });
    const config = inserted.config as { id: string; profileId: string; width: number };
    expect(config).toMatchObject({ id: inserted.id, profileId: "punetoria", width: 1200 });
  });

  it("gives a new cabinet the firm's legs and edging", async () => {
    const calls = mockTable({}, { newCabinets: { legHeightMm: 120, edgeBanding: { materialId: "firm:abs-2", thicknessMm: 2 } } });
    await expect(createFurnitureItem(PROJECT, { name: "Kendi", preset: "kendi-120" })).rejects.toThrow(/redirect:/);
    const inserted = calls.insert[0][0] as Record<string, unknown>;
    expect(inserted).toMatchObject({ height_mm: 900, config: { base: { height: 120 }, edgeBanding: { thickness: 2 }, materials: { edgeBanding: "firm:abs-2" } } });
  });

  it("rejects unknown presets and a request with both a type and a preset", async () => {
    mockTable({});
    expect((await createFurnitureItem(PROJECT, { name: "X", preset: "nope" }))?.fieldErrors?.type).toBeDefined();
    expect((await createFurnitureItem(PROJECT, { name: "X", type: "base_drawer", preset: "kendi-120" }))?.fieldErrors?.type).toBeDefined();
    expect((await createFurnitureItem(PROJECT, { name: "X" }))?.fieldErrors?.type).toBeDefined();
  });

  it("rejects unknown cabinet types and non-staff users", async () => {
    expect((await createFurnitureItem(PROJECT, { name: "X", type: "sofa" }))?.fieldErrors?.type).toBeDefined();
    session.getCurrentUser.mockResolvedValue(client);
    expect((await createFurnitureItem(PROJECT, { name: "X", type: "base_drawer" }))?.error).toMatch(/Nuk ke leje/);
  });

  it("saves a valid configuration with a stale-write check", async () => {
    const calls = mockTable({ data: { updated_at: "t2" } });
    const config = createDefaultConfig("wall_double_door", ITEM);
    const result = await saveFurnitureItem({ id: ITEM, projectId: PROJECT, name: "Wall", config, expectedUpdatedAt: "t1" });
    expect(result).toEqual({ updatedAt: "t2" });
    expect(calls.eq).toEqual(expect.arrayContaining([["updated_at", "t1"]]));
    expect((calls.update[0][0] as { components: unknown[] }).components.length).toBeGreaterThan(0);
  });

  it("never stores an invalid configuration", async () => {
    const calls = mockTable({ data: { updated_at: "t2" } });
    const config = { ...createDefaultConfig("base_single_door", ITEM), width: 100 };
    const result = await saveFurnitureItem({ id: ITEM, projectId: PROJECT, name: "Bad", config, expectedUpdatedAt: "t1" });
    expect(result).toMatchObject({ error: expect.stringMatching(/nuk është i vlefshëm/), issues: [expect.objectContaining({ path: "width" })] });
    expect(calls.update).toBeUndefined();
  });

  it("reports a conflict when the row changed elsewhere", async () => {
    mockTable({ data: null });
    const result = await saveFurnitureItem({ id: ITEM, projectId: PROJECT, name: "W", config: createDefaultConfig("wall_single_door", ITEM), expectedUpdatedAt: "old" });
    expect(result).toMatchObject({ conflict: true });
  });
});
