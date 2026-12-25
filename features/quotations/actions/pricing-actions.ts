"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { PRICING_LABELS } from "../labels";
import { catalogPriceSchema, workshopRatesSchema, workshopSettingsSchema } from "../schemas";

export type PricingActionResult = { ok: true } | { ok: false; error: string };

const NOT_ALLOWED = { ok: false, error: PRICING_LABELS.errors.notAllowed } as const;

function invalidField(path: PropertyKey | undefined): PricingActionResult {
  const field = String(path ?? "");
  const labels: Record<string, string> = PRICING_LABELS.fields;
  return { ok: false, error: PRICING_LABELS.errors.invalidField(labels[field] ?? field) };
}

async function isAdmin() {
  const user = await getCurrentUser();
  return !!user?.isActive && user.roles.includes("admin");
}

/** Saves only the three rates of "Standardi i punëtorisë", so edits made elsewhere to the other settings survive. */
export async function saveWorkshopRates(input: unknown): Promise<PricingActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = workshopRatesSchema.safeParse(input);
  if (!parsed.success) return invalidField(parsed.error.issues[0]?.path[0]);
  const rates = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("workshop_settings")
    .update({
      default_margin_pct: num(rates.defaultMarginPct),
      labor_hourly_rate: num(rates.laborHourlyRate),
      installation_per_cabinet: num(rates.installationPerCabinet),
    })
    .eq("singleton", true);
  if (error) return { ok: false, error: error.code === "42501" ? NOT_ALLOWED.error : PRICING_LABELS.errors.settingsFailed };
  revalidatePath("/admin");
  return { ok: true };
}
export async function saveWorkshopSettings(input: unknown): Promise<PricingActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = workshopSettingsSchema.safeParse(input);
  if (!parsed.success) return invalidField(parsed.error.issues[0]?.path[0]);
  const s = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("workshop_settings")
    .update({
      company_name: s.companyName ?? null,
      company_address: s.companyAddress ?? null,
      company_email: s.companyEmail,
      company_phone: s.companyPhone ?? null,
      company_tax_id: s.companyTaxId ?? null,
      currency: s.currency,
      default_margin_pct: s.defaultMarginPct === null ? null : Number(s.defaultMarginPct),
      default_tax_rate: s.defaultTaxRate === null ? null : Number(s.defaultTaxRate),
      labor_hourly_rate: num(s.laborHourlyRate),
      labor_minutes_per_part: num(s.laborMinutesPerPart),
      labor_minutes_per_cabinet: num(s.laborMinutesPerCabinet),
      installation_per_cabinet: num(s.installationPerCabinet),
      installation_per_countertop: num(s.installationPerCountertop),
      transport_cost: num(s.transportCost),
      quotation_validity_days: s.quotationValidityDays,
      quotation_terms: s.quotationTerms ?? null,
    })
    .eq("singleton", true);
  if (error) return { ok: false, error: error.code === "42501" ? NOT_ALLOWED.error : PRICING_LABELS.errors.settingsFailed };
  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Validated decimal text → number for the typed client. Safe: values have at most 10 integer and 4 fraction digits, so
 * they round-trip exactly through a double and Postgres stores them as exact numeric.
 */
function num(value: string | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** Sets (or, with an empty cost, removes) the supplier price of a catalog item for one unit. */
export async function saveCatalogPrice(input: unknown): Promise<PricingActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsed = catalogPriceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: PRICING_LABELS.errors.invalidPrice };
  const p = parsed.data;
  const supabase = await createClient();

  let existing = supabase.from("catalog_prices").select("id").eq("unit", p.unit);
  existing = p.materialId ? existing.eq("material_id", p.materialId) : existing.eq("hardware_id", p.hardwareId as string);
  const { data: row, error: readError } = await existing.maybeSingle();
  if (readError) return { ok: false, error: PRICING_LABELS.errors.saveFailed };

  let error;
  if (p.unitCost === null) {
    if (row) ({ error } = await supabase.from("catalog_prices").delete().eq("id", row.id));
  } else if (row) {
    ({ error } = await supabase.from("catalog_prices").update({ unit_cost: Number(p.unitCost), currency: p.currency, supplier: p.supplier ?? null }).eq("id", row.id));
  } else {
    ({ error } = await supabase.from("catalog_prices").insert({
      material_id: p.materialId,
      hardware_id: p.hardwareId,
      unit: p.unit,
      unit_cost: Number(p.unitCost),
      currency: p.currency,
      supplier: p.supplier ?? null,
    }));
  }
  if (error) return { ok: false, error: error.code === "42501" ? NOT_ALLOWED.error : PRICING_LABELS.errors.saveFailed };
  revalidatePath("/admin");
  return { ok: true };
}

export async function deleteCatalogPrice(id: string): Promise<PricingActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: PRICING_LABELS.errors.unknownPrice };
  const supabase = await createClient();
  const { error } = await supabase.from("catalog_prices").delete().eq("id", id);
  if (error) return { ok: false, error: PRICING_LABELS.errors.removeFailed };
  revalidatePath("/admin");
  return { ok: true };
}
