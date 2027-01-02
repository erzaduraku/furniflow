"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { PRICING_LABELS } from "../labels";
import { workshopSettingsSchema } from "../schemas";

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

export async function saveWorkshopSettings(input: unknown): Promise<PricingActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const supabase = await createClient();
  const parsed = workshopSettingsSchema.safeParse(input);
  if (!parsed.success) return invalidField(parsed.error.issues[0]?.path[0]);
  const s = parsed.data;
  const { error } = await supabase
    .from("workshop_settings")
    .update({
      company_name: s.companyName ?? null,
      company_address: s.companyAddress ?? null,
      company_email: s.companyEmail,
      company_phone: s.companyPhone ?? null,
      company_tax_id: s.companyTaxId ?? null,
      currency: s.currency,
      quotation_validity_days: s.quotationValidityDays,
      quotation_terms: s.quotationTerms ?? null,
    })
    .eq("singleton", true);
  if (error) return { ok: false, error: error.code === "42501" ? NOT_ALLOWED.error : PRICING_LABELS.errors.settingsFailed };
  revalidatePath("/admin");
  return { ok: true };
}
