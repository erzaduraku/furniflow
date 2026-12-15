import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { buildCustomerSearchFilters, ilikeContains } from "@/features/customers/queries/customer-queries";
import type { CurrentUser } from "@/lib/auth/session";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import { personName } from "../format";
import { PROJECT_PAGE_SIZE, UNASSIGNED, type ProjectSearchParams } from "../schemas/project-search";
import type {
  CustomerOption,
  EmployeeOption,
  ProjectDetails,
  ProjectHistoryEntry,
  ProjectListResult,
  ProjectPermissions,
  ProjectVersion,
  ProjectVersionDetails,
} from "../types";

type Client = SupabaseClient<Database>;

// All reads use the caller's session: RLS decides what is visible
// (admins: everything; employees: projects they are members of; clients never reach these screens).

const MAX_SEARCH_TERMS = 5;
const PERSON = "id, full_name, email";

function words(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_TERMS);
}

/** `ilike` pattern for a plain (non-`or`) filter: LIKE wildcards escaped. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** PostgREST `or` filters: every word must match the project name or code. */
export function buildProjectSearchFilters(query: string): string[] {
  return words(query).map((term) => {
    const value = ilikeContains(term);
    return `name.ilike.${value},code.ilike.${value}`;
  });
}

export async function listProjects(supabase: Client, params: ProjectSearchParams): Promise<ProjectListResult> {
  const from = (params.page - 1) * PROJECT_PAGE_SIZE;
  const to = from + PROJECT_PAGE_SIZE - 1;

  let query = supabase
    .from("projects")
    .select(
      `id, code, name, project_type, status, created_at, updated_at, deleted_at,
       customer:customers!inner(id, name),
       assignee:profiles!projects_assigned_to_fkey(${PERSON}),
       internals:project_internals(estimated_price)`,
      { count: "exact" },
    );

  query = params.view === "archived" ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  for (const filter of buildProjectSearchFilters(params.q)) query = query.or(filter);
  for (const term of words(params.customer)) query = query.ilike("customer.name", likePattern(term));
  if (params.status) query = query.eq("status", params.status);
  if (params.type) query = query.eq("project_type", params.type);
  if (params.assignee === UNASSIGNED) query = query.is("assigned_to", null);
  else if (params.assignee) query = query.eq("assigned_to", params.assignee);

  query = query.order("created_at", { ascending: params.sort === "oldest" }).order("id");

  const { data, count, error } = await query.range(from, to);

  // PGRST103: requested range is past the end of the result set.
  if (error?.code === "PGRST103") {
    return { projects: [], total: 0, page: params.page, pageCount: 0, outOfRange: true };
  }
  if (error) throw new Error("Failed to load projects", { cause: error });

  const total = count ?? 0;
  return {
    projects: data,
    total,
    page: params.page,
    pageCount: Math.ceil(total / PROJECT_PAGE_SIZE),
    outOfRange: total > 0 && data.length === 0,
  };
}

/** A project (archived ones only for admins, by RLS) with customer, people and staff-only fields. */
export async function getProject(supabase: Client, id: string): Promise<ProjectDetails | null> {
  if (!uuidSchema.safeParse(id).success) return null;

  const { data, error } = await supabase
    .from("projects")
    .select(
      `id, code, name, description, project_type, status, assigned_to, created_at, updated_at, deleted_at,
       customer:customers!inner(id, name, email, phone, city, deleted_at),
       assignee:profiles!projects_assigned_to_fkey(${PERSON}),
       creator:profiles!projects_created_by_fkey(${PERSON}),
       internals:project_internals(estimated_price, internal_notes)`,
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error("Failed to load project", { cause: error });
  return data;
}

/** Admin-only actual price; null for everyone else (RLS returns no row). */
export async function getActualPrice(supabase: Client, projectId: string): Promise<number | null> {
  const { data, error } = await supabase
    .from("project_financials")
    .select("actual_price")
    .eq("project_id", projectId)
    .maybeSingle();
  if (error) throw new Error("Failed to load project costs", { cause: error });
  return data?.actual_price ?? null;
}

export async function getProjectPermissions(
  supabase: Client,
  user: CurrentUser,
  projectId: string,
): Promise<ProjectPermissions> {
  if (user.roles.includes("admin")) return { isAdmin: true, canEdit: true };

  const { data, error } = await supabase
    .from("project_members")
    .select("member_role")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Failed to load project membership", { cause: error });
  return { isAdmin: false, canEdit: data?.member_role === "lead" || data?.member_role === "designer" };
}

export async function listProjectVersions(supabase: Client, projectId: string): Promise<ProjectVersion[]> {
  const { data, error } = await supabase
    .from("project_versions")
    .select(`id, version_number, label, notes, created_at, author:profiles!project_versions_created_by_fkey(${PERSON})`)
    .eq("project_id", projectId)
    .order("version_number", { ascending: false })
    .limit(50);
  if (error) throw new Error("Failed to load project versions", { cause: error });
  return data;
}

export async function getProjectVersion(
  supabase: Client,
  projectId: string,
  versionNumber: number,
): Promise<ProjectVersionDetails | null> {
  if (!uuidSchema.safeParse(projectId).success || !Number.isInteger(versionNumber) || versionNumber < 1) return null;

  const { data, error } = await supabase
    .from("project_versions")
    .select(
      `id, version_number, label, notes, created_at, snapshot, author:profiles!project_versions_created_by_fkey(${PERSON})`,
    )
    .eq("project_id", projectId)
    .eq("version_number", versionNumber)
    .maybeSingle();
  if (error) throw new Error("Failed to load project version", { cause: error });
  return data;
}

/** Audit trail for the project (admins only by RLS). */
export async function listProjectHistory(supabase: Client, projectId: string): Promise<ProjectHistoryEntry[]> {
  const { data, error } = await supabase
    .from("audit_logs")
    .select(`id, action, table_name, created_at, actor:profiles!audit_logs_actor_id_fkey(${PERSON})`)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw new Error("Failed to load project history", { cause: error });
  return data;
}

/**
 * Active staff who can be assigned. Admins see every admin and employee; employees only
 * see their own role row (RLS), so their list contains just themselves.
 */
export async function listAssignableStaff(supabase: Client): Promise<EmployeeOption[]> {
  const { data, error } = await supabase
    .from("user_roles")
    .select(`role:roles!inner(key), profile:profiles!user_roles_user_id_fkey(${PERSON}, is_active)`)
    .in("role.key", ["admin", "employee"]);
  if (error) throw new Error("Failed to load staff", { cause: error });

  const staff = new Map<string, EmployeeOption>();
  for (const row of data) {
    if (row.profile?.is_active) {
      staff.set(row.profile.id, { id: row.profile.id, name: personName(row.profile) });
    }
  }
  return [...staff.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Up to 20 active customers matching a search (all words must match name, email or phone). */
export async function searchCustomerOptions(supabase: Client, query: string): Promise<CustomerOption[]> {
  let request = supabase.from("customers").select("id, name, city").is("deleted_at", null);
  for (const filter of buildCustomerSearchFilters(query)) request = request.or(filter);
  const { data, error } = await request.order("name").limit(20);
  if (error) throw new Error("Failed to search customers", { cause: error });
  return data;
}

export async function getCustomerOption(supabase: Client, id: string): Promise<CustomerOption | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, city")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error("Failed to load customer", { cause: error });
  return data;
}
