import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { ilikeContains } from "@/features/customers/queries/customer-queries";
import { personName } from "@/features/projects/format";
import type { CurrentUser } from "@/lib/auth/session";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import { PRODUCTION_PAGE_SIZE, type ProductionSearchParams } from "../schemas";
import { STATUS_GROUPS, type InstallationStatus, type Priority, type ProductionStatus, type TaskStatus } from "../status";

type Client = SupabaseClient<Database>;
type Person = { id: string; full_name: string | null; email: string } | null;

// All reads use the caller's session: RLS shows staff the orders of projects they can access and orders/tasks assigned
// to them. Clients never reach production data.

const PERSON = "id, full_name, email";
const PRIORITY_ORDER: Priority[] = ["urgent", "high", "normal", "low"];
export const todayIso = () => new Date().toISOString().slice(0, 10);

function groupStatuses(group: ProductionSearchParams["group"]): readonly ProductionStatus[] | null {
  if (group === "all") return null;
  if (group === "completed" || group === "cancelled") return [group];
  return STATUS_GROUPS[group];
}

export type ProductionOrderRow = {
  id: string;
  order_number: string;
  status: ProductionStatus;
  priority: Priority;
  planned_start_date: string | null;
  planned_completion_date: string | null;
  actual_completion_date: string | null;
  created_at: string;
  updated_at: string;
  project: { id: string; name: string; code: string; customer: { name: string } | null } | null;
  assignee: Person;
};

const ORDER_LIST_COLUMNS = `id, order_number, status, priority, planned_start_date, planned_completion_date, actual_completion_date, created_at, updated_at,
  project:projects!production_orders_project_id_fkey(id, name, code, customer:customers!projects_customer_id_fkey(name)),
  assignee:profiles!production_orders_assigned_to_fkey(${PERSON})`;

export async function listProductionOrders(supabase: Client, params: ProductionSearchParams) {
  const from = (params.page - 1) * PRODUCTION_PAGE_SIZE;
  let query = supabase.from("production_orders").select(ORDER_LIST_COLUMNS, { count: "exact" });

  const statuses = params.status ? [params.status] : groupStatuses(params.group);
  if (statuses) query = query.in("status", [...statuses]);
  if (params.priority) query = query.eq("priority", params.priority);
  if (params.assignee) query = query.eq("assigned_to", params.assignee);
  if (params.project) query = query.eq("project_id", params.project);

  const term = params.q.trim();
  if (term) {
    const value = ilikeContains(term);
    const { data: projects } = await supabase.from("projects").select("id").or(`name.ilike.${value},code.ilike.${value}`).limit(100);
    const filters = [`order_number.ilike.${value}`];
    if (projects?.length) filters.push(`project_id.in.(${projects.map((p) => p.id).join(",")})`);
    query = query.or(filters.join(","));
  }

  if (params.sort === "oldest") query = query.order("created_at", { ascending: true });
  else if (params.sort === "due") query = query.order("planned_completion_date", { ascending: true, nullsFirst: false });
  else if (params.sort !== "priority") query = query.order("created_at", { ascending: false });

  // Priority is a text enum: sort in memory within the page window when requested (bounded by the page size × pages).
  if (params.sort === "priority") {
    const { data, error, count } = await query.order("created_at", { ascending: false }).limit(1000);
    if (error) throw new Error("Failed to load production orders", { cause: error });
    const rows = (data as ProductionOrderRow[]).sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority));
    const total = count ?? rows.length;
    const page = rows.slice(from, from + PRODUCTION_PAGE_SIZE);
    return { rows: page, total, pageCount: Math.ceil(total / PRODUCTION_PAGE_SIZE), outOfRange: total > 0 && page.length === 0 };
  }

  const { data, error, count } = await query.order("id").range(from, from + PRODUCTION_PAGE_SIZE - 1);
  if (error) throw new Error("Failed to load production orders", { cause: error });
  const total = count ?? 0;
  return { rows: data as ProductionOrderRow[], total, pageCount: Math.ceil(total / PRODUCTION_PAGE_SIZE), outOfRange: total > 0 && data.length === 0 };
}

export type BoardOrder = ProductionOrderRow & { installationStart: string | null; /** Manager of the project or assigned to the order. */ canMove: boolean };

/** Active orders for the stage board (capped). */
export async function listBoardOrders(supabase: Client, params: ProductionSearchParams, user: CurrentUser): Promise<BoardOrder[]> {
  let query = supabase.from("production_orders").select(ORDER_LIST_COLUMNS).in("status", [...STATUS_GROUPS.active]);
  if (params.priority) query = query.eq("priority", params.priority);
  if (params.assignee) query = query.eq("assigned_to", params.assignee);
  if (params.project) query = query.eq("project_id", params.project);
  const { data, error } = await query.order("planned_completion_date", { ascending: true, nullsFirst: false }).limit(300);
  if (error) throw new Error("Failed to load the production board", { cause: error });
  const orders = data as ProductionOrderRow[];
  if (!orders.length) return [];
  const [installations, managed] = await Promise.all([
    supabase
      .from("installations")
      .select("production_order_id, planned_start")
      .in("production_order_id", orders.map((o) => o.id))
      .neq("status", "cancelled"),
    supabase.from("project_members").select("project_id").eq("user_id", user.id).in("member_role", ["lead", "designer"]),
  ]);
  const failed = installations.error ?? managed.error;
  if (failed) throw new Error("Failed to load the production board", { cause: failed });
  const projects = new Set(managed.data!.map((m) => m.project_id));
  const canMove = (o: ProductionOrderRow) => user.roles.includes("admin") || o.assignee?.id === user.id || (!!o.project && projects.has(o.project.id));
  const starts = new Map(installations.data!.map((i) => [i.production_order_id, i.planned_start]));
  return orders.map((o) => ({ ...o, installationStart: starts.get(o.id) ?? null, canMove: canMove(o) }));
}

// ------------------------------------------------------------------------------------------------------ dashboard

export type DashboardStats = {
  counts: Record<keyof typeof STATUS_GROUPS, number>;
  overdueTasks: {
    id: string;
    title: string;
    due_date: string;
    status: TaskStatus;
    order: { id: string; order_number: string } | null;
    assignee: Person;
  }[];
  overdueTaskCount: number;
  overdueOrderCount: number;
  recentlyCompleted: ProductionOrderRow[];
};

export async function getDashboardStats(supabase: Client): Promise<DashboardStats> {
  const today = todayIso();
  const groups = Object.entries(STATUS_GROUPS) as [keyof typeof STATUS_GROUPS, readonly ProductionStatus[]][];
  const [countResults, overdue, overdueOrders, completed] = await Promise.all([
    Promise.all(groups.map(([, statuses]) => supabase.from("production_orders").select("id", { count: "exact", head: true }).in("status", [...statuses]))),
    supabase
      .from("production_tasks")
      .select(`id, title, due_date, status, order:production_orders!production_tasks_production_order_id_fkey(id, order_number), assignee:profiles!production_tasks_assigned_to_fkey(${PERSON})`, { count: "exact" })
      .lt("due_date", today)
      .not("status", "in", "(done,cancelled)")
      .order("due_date")
      .limit(10),
    supabase
      .from("production_orders")
      .select("id", { count: "exact", head: true })
      .lt("planned_completion_date", today)
      .not("status", "in", "(completed,cancelled)"),
    supabase.from("production_orders").select(ORDER_LIST_COLUMNS).eq("status", "completed").order("actual_completion_date", { ascending: false }).limit(5),
  ]);
  const failed = countResults.find((r) => r.error)?.error ?? overdue.error ?? overdueOrders.error ?? completed.error;
  if (failed) throw new Error("Failed to load production statistics", { cause: failed });

  const counts = Object.fromEntries(groups.map(([key], i) => [key, countResults[i].count ?? 0])) as DashboardStats["counts"];
  return {
    counts,
    overdueTasks: (overdue.data ?? []) as DashboardStats["overdueTasks"],
    overdueTaskCount: overdue.count ?? 0,
    overdueOrderCount: overdueOrders.count ?? 0,
    recentlyCompleted: (completed.data ?? []) as ProductionOrderRow[],
  };
}

// ------------------------------------------------------------------------------------------------------ details

export type ProductionTask = {
  id: string;
  stage: ProductionStatus;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  planned_start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  notes: string | null;
  assigned_to: string | null;
  updated_at: string;
  assignee: Person;
};

export type ProductionEvent = {
  id: string;
  event_type: string;
  from_value: string | null;
  to_value: string | null;
  details: Record<string, unknown>;
  created_at: string;
  task_id: string | null;
  actor: Person;
};

export type Installation = {
  id: string;
  planned_start: string;
  planned_end: string;
  address: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  status: InstallationStatus;
  completed_at: string | null;
  notes: string | null;
  team: { user_id: string; profile: Person }[];
};

export type ProductionOrderDetails = {
  id: string;
  order_number: string;
  status: ProductionStatus;
  priority: Priority;
  planned_start_date: string | null;
  planned_completion_date: string | null;
  actual_start_date: string | null;
  actual_completion_date: string | null;
  assigned_to: string | null;
  notes: string | null;
  manufacturing_snapshot_id: string;
  source_project_version: number | null;
  source_input_hash: string;
  quotation_id: string | null;
  status_changed_at: string | null;
  created_at: string;
  updated_at: string;
  project: {
    id: string;
    name: string;
    code: string;
    status: string;
    site_address: string | null;
    customer: { id: string; name: string; email: string | null; phone: string | null } | null;
  } | null;
  assignee: Person;
  creator: Person;
  tasks: ProductionTask[];
  installation: Installation | null;
  events: ProductionEvent[];
};

export async function getProductionOrder(supabase: Client, id: string): Promise<ProductionOrderDetails | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const { data: order, error } = await supabase
    .from("production_orders")
    .select(
      `id, order_number, status, priority, planned_start_date, planned_completion_date, actual_start_date, actual_completion_date, assigned_to, notes,
       manufacturing_snapshot_id, source_project_version, source_input_hash, quotation_id, status_changed_at, created_at, updated_at,
       project:projects!production_orders_project_id_fkey(id, name, code, status, site_address, customer:customers!projects_customer_id_fkey(id, name, email, phone)),
       assignee:profiles!production_orders_assigned_to_fkey(${PERSON}), creator:profiles!production_orders_created_by_fkey(${PERSON})`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Failed to load the production order", { cause: error });
  if (!order) return null;

  const [tasks, installation, events] = await Promise.all([
    supabase
      .from("production_tasks")
      .select(`id, stage, title, description, status, priority, planned_start_date, due_date, completed_at, notes, assigned_to, updated_at, assignee:profiles!production_tasks_assigned_to_fkey(${PERSON})`)
      .eq("production_order_id", id)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at"),
    supabase
      .from("installations")
      .select(`id, planned_start, planned_end, address, contact_name, contact_phone, contact_email, status, completed_at, notes, team:installation_team(user_id, profile:profiles!installation_team_user_id_fkey(${PERSON}))`)
      .eq("production_order_id", id)
      .maybeSingle(),
    supabase
      .from("production_events")
      .select(`id, event_type, from_value, to_value, details, created_at, task_id, actor:profiles!production_events_actor_id_fkey(${PERSON})`)
      .eq("production_order_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const failed = tasks.error ?? installation.error ?? events.error;
  if (failed) throw new Error("Failed to load production details", { cause: failed });

  return {
    ...(order as Omit<ProductionOrderDetails, "tasks" | "installation" | "events">),
    tasks: (tasks.data ?? []) as ProductionTask[],
    installation: (installation.data as Installation | null) ?? null,
    events: (events.data ?? []) as ProductionEvent[],
  };
}

/** Latest project version number (to warn when the design changed after the order was created). */
export async function getLatestProjectVersion(supabase: Client, projectId: string): Promise<number | null> {
  const { data } = await supabase.from("project_versions").select("version_number").eq("project_id", projectId).order("version_number", { ascending: false }).limit(1).maybeSingle();
  return data?.version_number ?? null;
}

export type AssigneeOption = { id: string; name: string };

/**
 * People who may be assigned on a project: active admins and the project's members (the database rejects anyone
 * else). Admins see every admin; other users see the members visible to them.
 */
export async function listProjectAssignees(supabase: Client, projectId: string): Promise<AssigneeOption[]> {
  const [members, admins] = await Promise.all([
    supabase.from("project_members").select(`profile:profiles!project_members_user_id_fkey(${PERSON}, is_active)`).eq("project_id", projectId),
    supabase.from("user_roles").select(`role:roles!inner(key), profile:profiles!user_roles_user_id_fkey(${PERSON}, is_active)`).eq("role.key", "admin"),
  ]);
  const people = new Map<string, AssigneeOption>();
  for (const row of [...(members.data ?? []), ...(admins.data ?? [])]) {
    if (row.profile?.is_active) people.set(row.profile.id, { id: row.profile.id, name: personName(row.profile) });
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Orders of one project (project page / creation checks). */
export async function listProjectOrders(supabase: Client, projectId: string) {
  const { data, error } = await supabase
    .from("production_orders")
    .select("id, order_number, status, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return data;
}
