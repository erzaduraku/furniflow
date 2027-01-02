import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isNotMigrated, untyped } from "@/features/hardware/queries";
import type { Database } from "@/types/database";

import type { OrderFacts } from "../approval";

type Row = {
  stage: string;
  materials_at: string | null;
  production_at: string | null;
  control_at: string | null;
  ready_at: string | null;
  install_start: string | null;
  install_end: string | null;
};

/** The order of a project as its client may see it (the database checks the share). */
export async function getOrderFacts(supabase: SupabaseClient<Database>, projectId: string): Promise<OrderFacts> {
  const [order, approval] = await Promise.all([
    untyped(supabase).rpc("portal_order", { p_project_id: projectId }),
    supabase.from("design_approvals").select("created_at").eq("project_id", projectId).eq("decision", "approved").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  // Before the migration there is no function; the screen still shows the approval.
  if (order.error && !isNotMigrated(order.error.code) && order.error.code !== "PGRST202") throw new Error("Failed to load the order", { cause: order.error });
  if (approval.error) throw new Error("Failed to load the approval", { cause: approval.error });
  const row = (order.data as Row[] | null)?.[0] ?? null;
  return {
    stage: row?.stage ?? null,
    approvedAt: approval.data?.created_at ?? null,
    materialsAt: row?.materials_at ?? null,
    productionAt: row?.production_at ?? null,
    controlAt: row?.control_at ?? null,
    installStart: row?.install_start ?? null,
    installEnd: row?.install_end ?? null,
  };
}
