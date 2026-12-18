import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { buildCustomerSearchFilters } from "./customer-queries";

type Client = SupabaseClient<Database>;

export const CUSTOMER_LIST_PAGE_SIZE = 25;

export type CustomerRow = { id: string; name: string; city: string | null; projectCount: number };

/** Customers for the list column (RLS: admins all, employees customers of their projects). */
export async function listCustomerRows(
  supabase: Client,
  params: { q: string; page: number },
): Promise<{ customers: CustomerRow[]; total: number; pageCount: number }> {
  const from = (params.page - 1) * CUSTOMER_LIST_PAGE_SIZE;
  let query = supabase.from("customers").select("id, name, city, projects(count)", { count: "exact" }).is("deleted_at", null);
  for (const filter of buildCustomerSearchFilters(params.q)) query = query.or(filter);
  const { data, count, error } = await query
    .order("last_name")
    .order("first_name")
    .order("id")
    .range(from, from + CUSTOMER_LIST_PAGE_SIZE - 1);
  if (error?.code === "PGRST103") return { customers: [], total: count ?? 0, pageCount: Math.ceil((count ?? 0) / CUSTOMER_LIST_PAGE_SIZE) };
  if (error) throw new Error("Failed to load customers", { cause: error });
  const total = count ?? 0;
  return {
    customers: data.map((row) => ({ id: row.id, name: row.name, city: row.city, projectCount: row.projects[0]?.count ?? 0 })),
    total,
    pageCount: Math.ceil(total / CUSTOMER_LIST_PAGE_SIZE),
  };
}

/** Whether any of the projects has an active client share (the client can open the portal). */
export async function hasPortalAccess(supabase: Client, projectIds: readonly string[]): Promise<boolean> {
  if (projectIds.length === 0) return false;
  const { data } = await supabase
    .from("client_shares")
    .select("id, expires_at")
    .in("project_id", projectIds)
    .is("revoked_at", null)
    .limit(20);
  const now = Date.now();
  return (data ?? []).some((share) => !share.expires_at || new Date(share.expires_at).getTime() > now);
}
