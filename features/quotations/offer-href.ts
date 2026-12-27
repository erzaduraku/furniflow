import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

export const newQuotationHref = (projectId: string) => `/quotations/new?project=${projectId}`;

/** Where "Hap ofertën" leads: the project's latest version (a cancelled or rejected one only if there is no other), else the new-quotation form for it. Admins only (RLS). */
export async function offerHrefForProject(supabase: SupabaseClient<Database>, projectId: string): Promise<string> {
  const { data, error } = await supabase
    .from("quotations")
    .select("id, status")
    .eq("project_id", projectId)
    .is("superseded_at", null)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Failed to load the project's quotation", { cause: error });
  const offer = data.find((q) => q.status !== "cancelled" && q.status !== "rejected") ?? data[0];
  return offer ? `/quotations/${offer.id}` : newQuotationHref(projectId);
}
