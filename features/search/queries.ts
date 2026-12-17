import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { ilikeContains } from "@/features/customers/queries/customer-queries";
import type { Database } from "@/types/database";

import type { SearchResults } from "./types";

type Client = SupabaseClient<Database>;

const LIMIT = 5;
const MAX_TERMS = 4;

function terms(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean).slice(0, MAX_TERMS);
}

function joinName(first: string | null | undefined, last: string | null | undefined): string {
  return [first, last].filter(Boolean).join(" ");
}

/** Searches projects, customers and quotations with the caller's session: RLS decides what is visible. */
export async function searchEverything(supabase: Client, query: string, includeQuotations: boolean): Promise<SearchResults> {
  const words = terms(query);
  if (words.length === 0) return { projects: [], customers: [], quotations: [] };

  let projects = supabase
    .from("projects")
    .select("id, name, code, customers(first_name, last_name)")
    .is("deleted_at", null);
  for (const word of words) {
    const value = ilikeContains(word);
    projects = projects.or(`name.ilike.${value},code.ilike.${value}`);
  }

  let customers = supabase
    .from("customers")
    .select("id, first_name, last_name, city, phone")
    .is("deleted_at", null);
  for (const word of words) {
    const value = ilikeContains(word);
    customers = customers.or(["first_name", "last_name", "email", "phone"].map((column) => `${column}.ilike.${value}`).join(","));
  }

  const quotations = includeQuotations
    ? supabase
        .from("quotations")
        .select("id, quotation_number, version_number, projects(name)")
        .ilike("quotation_number", `%${words.join("").replace(/[\\%_]/g, (char) => `\\${char}`)}%`)
        .order("created_at", { ascending: false })
        .limit(LIMIT)
    : null;

  const [projectRows, customerRows, quotationRows] = await Promise.all([
    projects.order("updated_at", { ascending: false }).limit(LIMIT),
    customers.order("last_name").limit(LIMIT),
    quotations,
  ]);

  return {
    projects: (projectRows.data ?? []).map((row) => ({
      id: row.id,
      href: `/projects/${row.id}`,
      title: row.name,
      subtitle: [row.code, joinName(row.customers?.first_name, row.customers?.last_name)].filter(Boolean).join(" · "),
    })),
    customers: (customerRows.data ?? []).map((row) => ({
      id: row.id,
      href: `/customers/${row.id}`,
      title: joinName(row.first_name, row.last_name),
      subtitle: [row.city, row.phone].filter(Boolean).join(" · "),
    })),
    quotations: (quotationRows?.data ?? []).map((row) => ({
      id: row.id,
      href: `/quotations/${row.id}`,
      title: row.quotation_number,
      subtitle: [row.projects?.name, `v${row.version_number}`].filter(Boolean).join(" · "),
    })),
  };
}
