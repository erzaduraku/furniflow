"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { untyped } from "@/features/hardware/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { SETTINGS_LABELS } from "./labels";
import { isEdging, materialSchema, standardSchema } from "./materials";

const errors = SETTINGS_LABELS.materials.errors;
const standardErrors = SETTINGS_LABELS.standard.errors;

export type SettingsResult = { ok: true } | { ok: false; error: string };

async function isAdmin() {
  const user = await getCurrentUser();
  return !!user?.isActive && user.roles.includes("admin");
}

/** Legs and edging of new cabinets. Saved cabinets are not touched. */
export async function saveWorkshopStandard(input: unknown): Promise<SettingsResult> {
  if (!(await isAdmin())) return { ok: false, error: standardErrors.notAllowed };
  const parsed = standardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.path[0] === "legHeightMm" ? standardErrors.legs : standardErrors.edging };
  const { edgeBandingId, legHeightMm } = parsed.data;
  const supabase = await createClient();
  const { data: material } = await supabase.from("materials").select("category, thickness_mm").eq("id", edgeBandingId).eq("is_active", true).maybeSingle();
  if (!material || !isEdging({ category: material.category, thicknessMm: material.thickness_mm })) return { ok: false, error: standardErrors.edging };
  const { data, error } = await untyped(supabase)
    .from("workshop_settings")
    .update({ default_leg_height_mm: legHeightMm, default_edge_banding_id: edgeBandingId })
    .eq("singleton", true)
    .select("id");
  if (error || data.length === 0) return { ok: false, error: standardErrors.failed };
  revalidatePath("/admin");
  return { ok: true };
}

export async function addMaterials(input: unknown): Promise<SettingsResult> {
  if (!(await isAdmin())) return { ok: false, error: errors.notAllowed };
  const parsed = z.array(materialSchema).min(1).max(1000).safeParse(input);
  if (!parsed.success) return { ok: false, error: errors.invalid };
  const supabase = await createClient();
  const { error } = await supabase.from("materials").insert(
    parsed.data.map((m) => ({
      id: `material:${crypto.randomUUID()}`,
      name: m.name,
      category: m.category,
      sheet_length_mm: m.lengthMm,
      sheet_width_mm: m.widthMm,
      thickness_mm: m.thicknessMm,
      has_grain: m.hasGrain,
    })),
  );
  if (error) return { ok: false, error: error.code === "42501" ? errors.notAllowed : errors.failed };
  revalidatePath("/admin");
  return { ok: true };
}
