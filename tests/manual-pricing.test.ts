import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const catalog = vi.hoisted(() => ({ loadManufacturingCatalog: vi.fn(async () => ({ catalog: {} })) }));
vi.mock("@/features/manufacturing/queries/manufacturing-queries", () => catalog);
vi.mock("@/features/hardware/queries", () => ({ loadActivePriceList: vi.fn(async () => null), loadHardwareRules: vi.fn() }));
vi.mock("@/features/furniture/materials/load-catalog", () => ({ loadMaterialCatalog: vi.fn() }));
vi.mock("@/features/furniture/queries/furniture-queries", () => ({ getRoomFurnitureLayout: vi.fn() }));
vi.mock("@/features/projects/queries/project-queries", () => ({ getProject: vi.fn(), getProjectPermissions: vi.fn() }));
vi.mock("@/features/rooms/queries/room-queries", () => ({ getRoomDocument: vi.fn(), listRooms: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import type { ManufacturingInput, ManufacturingResult } from "@/engines/manufacturing";
import { loadPricing } from "@/features/kitchen/queries";
import { extraItem, hasManualTotal, includedItems, includedLines, manualSummary, totalItem } from "@/features/quotations/manual";
import { calculateTotals } from "@/features/quotations/pricing/engine";

/** Answers every query with the workshop settings row (or none). */
function client(settings: Record<string, unknown> | null) {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "not", "order", "limit"]) chain[m] = () => chain;
  chain.maybeSingle = async () => ({ data: settings, error: null });
  // A list read (the project's quotations) finds nothing.
  chain.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
  return { from: () => chain } as never;
}

beforeEach(() => vi.clearAllMocks());

describe("design screens", () => {
  it("give admins the way to the offer and no prices", async () => {
    const pricing = await loadPricing(client(null), { id: "p", isAdmin: true });
    expect(pricing).toMatchObject({ offerHref: "/quotations/new?project=p" });
    expect(pricing).not.toHaveProperty("offer");
  });
});

describe("typed price", () => {
  const totals = (price: string | null) =>
    calculateTotals({ items: [totalItem(price, "t"), extraItem("Montim special", "200", "x")], discountType: "amount", discountValue: "100", taxRate: null });

  it("adds the extra lines and subtracts the discount", () => {
    expect(totals("4000").total).toBe("4100.00");
    expect(totals("4000.10").total).toBe("4100.10");
    expect(manualSummary([totalItem("4000", "t"), extraItem("Montim special", "200", "x")])).toEqual({ total: "4000", extras: "200.00", included: ["Montim special"] });
  });

  it("requires a total above zero", () => {
    for (const price of [null, "", "0", "abc"]) expect(hasManualTotal([totalItem(price, "t")])).toBe(false);
    expect(hasManualTotal([totalItem("0.01", "t")])).toBe(true);
    // An empty total is a missing price, which the database refuses to send.
    expect(totals(null).pricingComplete).toBe(false);
  });
});

describe("included lines", () => {
  const bom = (kind: string, itemId: string, name: string, category: string) => ({ kind, itemId, name, category });
  const result = {
    summary: { cabinets: 3 },
    bom: [bom("board", "w", "Iveri e bardhë", "melamine"), bom("board", "o", "Lis", "worktop"), bom("hardware", "h", "Mentesha 110°", "hinge"), bom("hardware", "s", "Vida 4x30", "screw")],
    parts: [
      { source: "cabinet", materialSlot: "front", materialId: "w" },
      { source: "cabinet", materialSlot: "body", materialId: "w" },
      { source: "countertop", materialSlot: "worktop", materialId: "o" },
    ],
  } as unknown as ManufacturingResult;
  const input = { cabinets: [{ config: { sections: [{ appliance: "oven" }, { appliance: null }] } }, { config: null }] } as unknown as Pick<ManufacturingInput, "cabinets">;

  it("describes the kitchen without prices", () => {
    const lines = includedLines(result, input);
    expect(lines).toEqual(["Kabinete: 3", "Frontet: Iveri e bardhë", "Trupi: Iveri e bardhë", "Banaku: Lis", "Menteshat: Mentesha 110°", "Pajisjet: furra"]);
    let n = 0;
    for (const item of includedItems(lines, () => `i${n++}`)) expect(item.unitPrice).toBe("0");
  });
});
