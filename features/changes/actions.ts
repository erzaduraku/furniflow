"use server";

import { revalidatePath } from "next/cache";

import { generateCabinet, type CabinetConfig } from "@/engines/cabinet";
import { preproductionDb } from "@/features/production/queries/preproduction-db";
import { getApprovalInfo } from "@/features/production/queries/preproduction-queries";
import { STAFF_ROLES, hasAnyRole } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Json } from "@/types/database";

import { CHANGE_LABELS as L } from "./labels";

/** "Ktheje te versioni N": the database checks the editor's rights and writes the approved design back in one step. */
export async function restoreApprovedVersion(projectId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user?.isActive || !hasAnyRole(user.roles, STAFF_ROLES) || !uuidSchema.safeParse(projectId).success) return { ok: false, error: L.errors.notAllowed };
  const supabase = await createClient();
  const { approvedReviewId } = await getApprovalInfo(supabase, projectId);
  if (!approvedReviewId) return { ok: false, error: L.errors.failed };
  const { error } = await preproductionDb(supabase).rpc("restore_approved_design", { p_review_id: approvedReviewId });
  if (error) return { ok: false, error: error.code === "42501" ? L.errors.notAllowed : error.code === "22023" ? L.errors.stage : L.errors.failed };

  // Parts are derived from the configuration and are not part of the snapshot: regenerate them.
  const { data: items } = await supabase.from("furniture_items").select("id, config").eq("project_id", projectId);
  await Promise.all(
    (items ?? []).map((item) => {
      const result = generateCabinet(item.config as unknown as CabinetConfig);
      return result.ok ? supabase.from("furniture_items").update({ components: result.cabinet.parts as unknown as NonNullable<Json> }).eq("id", item.id) : null;
    }),
  );
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/production", "layout");
  return { ok: true };
}
