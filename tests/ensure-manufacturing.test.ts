import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_MANUFACTURING_SETTINGS, manufacturingInputHash, type ManufacturingInput } from "@/engines/manufacturing";

const getSnapshot = vi.fn();
const loadManufacturingInput = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/features/manufacturing/queries/manufacturing-queries", () => ({ getSnapshot, loadManufacturingInput }));

const { ensureManufacturing } = await import("@/features/manufacturing/queries/ensure");

const PROJECT = { id: "p", name: "Kuzhina", code: null };
const inputWith = (cabinets: number): ManufacturingInput => ({
  project: { ...PROJECT, version: 1 },
  cabinets: Array.from({ length: cabinets }, (_, i) => ({ instanceId: `c${i}`, name: "K", config: {}, engineVersion: 1 })),
  countertops: [],
  catalog: { materials: [], hardware: [] },
  settings: DEFAULT_MANUFACTURING_SETTINGS,
});

const rpc = vi.fn();
const ensure = (settings?: typeof DEFAULT_MANUFACTURING_SETTINGS) => ensureManufacturing({ rpc } as never, PROJECT, settings);
const snapshots = (latest: unknown) => getSnapshot.mockResolvedValue({ snapshot: latest, tableMissing: false });

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: "new", error: null });
});

describe("ensureManufacturing", () => {
  it("returns the newest snapshot without writing when the design is the same", async () => {
    loadManufacturingInput.mockResolvedValue({ input: inputWith(1) });
    const latest = { id: "old", inputHash: manufacturingInputHash(inputWith(1)), result: { settings: DEFAULT_MANUFACTURING_SETTINGS } };
    snapshots(latest);
    expect(await ensure()).toMatchObject({ ok: true, snapshot: latest });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stores once when the design changed, with the settings of the last calculation", async () => {
    const saw = { ...DEFAULT_MANUFACTURING_SETTINGS, cutting: { kerfMm: 3, trimMm: 5 } };
    loadManufacturingInput.mockResolvedValue({ input: inputWith(1) });
    snapshots({ id: "old", inputHash: "another-design", result: { settings: saw } });
    expect(await ensure()).toMatchObject({ ok: true, snapshot: { id: "new" } });
    expect(loadManufacturingInput).toHaveBeenCalledWith(expect.anything(), PROJECT, saw);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("store_manufacturing_snapshot", { p_row: expect.objectContaining({ project_id: "p" }) });
  });

  it("stores nothing for a kitchen without cabinets, unless it is asked to regenerate", async () => {
    loadManufacturingInput.mockResolvedValue({ input: inputWith(0) });
    snapshots(null);
    expect(await ensure()).toMatchObject({ ok: true, snapshot: null });
    expect(rpc).not.toHaveBeenCalled();
    await ensure(DEFAULT_MANUFACTURING_SETTINGS);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("says that the setup is missing when the function is not in the database yet", async () => {
    loadManufacturingInput.mockResolvedValue({ input: inputWith(1) });
    snapshots(null);
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    expect((await ensure()).ok).toBe(false);
  });
});
