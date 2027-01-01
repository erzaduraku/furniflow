import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ auto: false, saved: null as Record<string, unknown> | null }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn(async () => ({ isActive: true, roles: ["admin"] })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({ maybeSingle: async () => ({ data: { auto_pricing: db.auto }, error: null }) }),
      update: (values: Record<string, unknown>) => ((db.saved = values), { eq: async () => ({ error: null }) }),
    }),
  }),
}));

import { saveWorkshopSettings } from "@/features/quotations/actions/pricing-actions";

const RATES = ["default_margin_pct", "labor_hourly_rate", "labor_minutes_per_part", "labor_minutes_per_cabinet", "installation_per_cabinet", "installation_per_countertop", "transport_cost"];
const form = { companyName: "Druri", companyEmail: "", currency: "EUR", defaultTaxRate: "18", quotationValidityDays: "30", quotationTerms: "", defaultMarginPct: "", laborHourlyRate: "12.5", laborMinutesPerPart: "", laborMinutesPerCabinet: "", installationPerCabinet: "", installationPerCountertop: "", transportCost: "" };

beforeEach(() => {
  db.saved = null;
});

describe("the Oferta settings", () => {
  it("do not write the hidden values of automatic pricing while it is off", async () => {
    db.auto = false;
    expect(await saveWorkshopSettings({ ...form, laborHourlyRate: "not shown, not checked" })).toEqual({ ok: true });
    expect(db.saved).toMatchObject({ company_name: "Druri", currency: "EUR", default_tax_rate: 18, quotation_validity_days: 30 });
    for (const key of RATES) expect(db.saved).not.toHaveProperty(key);
  });

  it("write them while it is on, and refuse a wrong one", async () => {
    db.auto = true;
    expect(await saveWorkshopSettings(form)).toEqual({ ok: true });
    expect(db.saved).toMatchObject({ labor_hourly_rate: 12.5, default_margin_pct: null });
    expect((await saveWorkshopSettings({ ...form, laborHourlyRate: "abc" })).ok).toBe(false);
  });
});
