import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import { CUSTOMER_PAGE_SIZE, type CustomerSearchParams } from "../schemas/customer-search";
import type { CustomerDetails, CustomerListResult } from "../types";

type Client = SupabaseClient<Database>;

// All reads use the caller's session: RLS decides which customers are visible
// (admins: all; employees: customers of their assigned projects; clients: none).

const SEARCH_COLUMNS = ["first_name", "last_name", "email", "phone", "city"] as const;
const MAX_SEARCH_TERMS = 5;

/** Escapes LIKE wildcards, then quotes the value for a PostgREST filter. */
export function ilikeContains(term: string): string {
  const like = term.replace(/[\\%_]/g, (char) => `\\${char}`);
  return `"%${like.replace(/["\\]/g, (char) => `\\${char}`)}%"`;
}

/**
 * PostgREST `or` filters for a search query: every word must match one of the
 * name, email or phone columns ("ana krasniqi" matches first + last name).
 */
export function buildCustomerSearchFilters(query: string): string[] {
  const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_TERMS);
  return terms.map((term) => {
    const value = ilikeContains(term);
    return SEARCH_COLUMNS.map((column) => `${column}.ilike.${value}`).join(",");
  });
}

export async function listCustomers(
  supabase: Client,
  params: CustomerSearchParams,
): Promise<CustomerListResult> {
  const from = (params.page - 1) * CUSTOMER_PAGE_SIZE;
  const to = from + CUSTOMER_PAGE_SIZE - 1;

  let query = supabase
    .from("customers")
    .select("id, first_name, last_name, email, phone, city, created_at", { count: "exact" })
    .is("deleted_at", null);

  for (const filter of buildCustomerSearchFilters(params.q)) query = query.or(filter);
  if (params.city) query = query.eq("city", params.city);

  query =
    params.sort === "name"
      ? query.order("last_name").order("first_name")
      : query.order("created_at", { ascending: params.sort === "oldest" });
  query = query.order("id");

  const { data, count, error } = await query.range(from, to);

  // PGRST103: requested range is past the end of the result set.
  if (error?.code === "PGRST103") {
    return { customers: [], total: 0, page: params.page, pageCount: 0, outOfRange: true };
  }
  if (error) throw new Error("Failed to load customers", { cause: error });

  const total = count ?? 0;
  return {
    customers: data,
    total,
    page: params.page,
    pageCount: Math.ceil(total / CUSTOMER_PAGE_SIZE),
    outOfRange: total > 0 && data.length === 0,
  };
}

export async function listCustomerCities(supabase: Client): Promise<string[]> {
  const { data, error } = await supabase.rpc("customer_cities");
  if (error) throw new Error("Failed to load cities", { cause: error });
  return data;
}

/** A non-archived customer with its visible, non-deleted projects, or null. */
export async function getCustomer(supabase: Client, id: string): Promise<CustomerDetails | null> {
  if (!uuidSchema.safeParse(id).success) return null;

  const { data, error } = await supabase
    .from("customers")
    .select(
      "id, first_name, last_name, email, phone, address_line1, city, internal_notes, created_at, updated_at, projects(id, code, name, status, project_type, created_at, updated_at)",
    )
    .eq("id", id)
    .is("deleted_at", null)
    .is("projects.deleted_at", null)
    .order("created_at", { referencedTable: "projects", ascending: false })
    .maybeSingle();

  if (error) throw new Error("Failed to load customer", { cause: error });
  return data;
}
