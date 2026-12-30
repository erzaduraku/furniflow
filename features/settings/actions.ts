"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { SETTINGS_LABELS } from "./labels";
import { materialSchema } from "./materials";

const errors = SETTINGS_LABELS.materials.errors;

export type AddMaterialsResult = { ok: true } | { ok: false; error: string };

export async function addMaterials(input: unknown): Promise<AddMaterialsResult> {
  const user = await getCurrentUser();
  if (!user?.isActive || !user.roles.includes("admin")) return { ok: false, error: errors.notAllowed };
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
