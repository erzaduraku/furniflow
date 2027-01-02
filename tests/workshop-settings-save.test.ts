import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ saved: null as Record<string, unknown> | null }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn(async () => ({ isActive: true, roles: ["admin"] })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ update: (values: Record<string, unknown>) => ((db.saved = values), { eq: async () => ({ error: null }) }) }),
  }),
}));

import { saveWorkshopSettings } from "@/features/quotations/actions/pricing-actions";

const RATES = ["default_margin_pct", "labor_hourly_rate", "labor_minutes_per_part", "labor_minutes_per_cabinet", "installation_per_cabinet", "installation_per_countertop", "transport_cost"];
const form = { companyName: "Druri", companyEmail: "", currency: "EUR", quotationValidityDays: "30", quotationTerms: "" };

beforeEach(() => {
  db.saved = null;
});

describe("the Oferta settings", () => {
  it("save the company and the offer terms, and never touch the old rates", async () => {
    expect(await saveWorkshopSettings({ ...form, laborHourlyRate: "12.5" })).toEqual({ ok: true });
    expect(db.saved).toMatchObject({ company_name: "Druri", currency: "EUR", quotation_validity_days: 30 });
    for (const key of RATES) expect(db.saved).not.toHaveProperty(key);
  });

  it("refuse a wrong value", async () => {
    expect((await saveWorkshopSettings({ ...form, quotationValidityDays: "abc" })).ok).toBe(false);
    expect(db.saved).toBeNull();
  });
});
