import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { ilikeContains } from "@/features/customers/queries/customer-queries";
import { PRODUCTION_STATUS_LABELS, type ProductionStatus } from "@/features/production/status";
import { formatDateSq, formatDateTimeSq } from "@/lib/format/date-sq";
import type { Database } from "@/types/database";

import { asksForChange, deriveJourney, describeNextStep, latestReviewStatus, type Journey, type NextStep } from "../journey";
import { projectsAwaitingPrice } from "./price-queries";

type Client = SupabaseClient<Database>;

// Reads use the caller's session: RLS limits employees to their projects and hides quotations from them.

const OVERVIEW_SELECT = `id, code, name, description, project_type, status, site_address, updated_at, deleted_at, customer_id,
  customers(id, first_name, last_name, city),
  rooms(id, deleted_at),
  quotations(id, status, superseded_at, archived_at, created_at),
  design_reviews(status, review_number, published_at),
  change_requests(status, created_at),
  production_orders(id, status, created_at, installations(planned_start, status))` as const;

export type ProjectOverview = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  projectType: string;
  status: string;
  siteAddress: string | null;
  customer: { id: string; name: string; city: string | null } | null;
  journey: Journey;
  nextStep: NextStep;
  productionOrderId: string | null;
  installationAt: string | null;
  updatedAt: string;
};

export const PROJECT_TABS = ["active", "waiting", "workshop", "finished", "all", "archived"] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

const TAB_STATUSES: Record<Exclude<ProjectTab, "all" | "archived">, readonly string[]> = {
  active: ["draft", "designing", "waiting_for_client_approval", "approved", "in_production", "ready_for_installation", "installed"],
  waiting: ["waiting_for_client_approval"],
  workshop: ["approved", "in_production", "ready_for_installation"],
  finished: ["installed", "completed"],
};

export const PROJECT_OVERVIEW_PAGE_SIZE = 20;

type OverviewRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  project_type: string;
  status: string;
  site_address: string | null;
  updated_at: string;
  customers: { id: string; first_name: string; last_name: string; city: string | null } | null;
  rooms: { id: string; deleted_at: string | null }[];
  quotations: { id: string; status: string; superseded_at: string | null; archived_at: string | null; created_at: string }[];
  design_reviews: { status: string; review_number: number; published_at: string }[];
  change_requests: { status: string; created_at: string }[];
  production_orders: { id: string; status: string; created_at: string; installations: { planned_start: string; status: string } | { planned_start: string; status: string }[] | null }[];
};

function firstInstallation(order: OverviewRow["production_orders"][number] | undefined) {
  if (!order?.installations) return null;
  const list = Array.isArray(order.installations) ? order.installations : [order.installations];
  return list.find((item) => item.status !== "cancelled") ?? null;
}

function toOverview(row: OverviewRow, measurementAt: string | null, priceMissing: boolean): ProjectOverview {
  const orders = [...row.production_orders].filter((order) => order.status !== "cancelled").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const order = orders[0];
  const installation = firstInstallation(order);
  const reviewStatus = latestReviewStatus(row.design_reviews, row.change_requests);
  // The same offer the project page counts: the newest live one.
  const offer = row.quotations
    .filter((q) => !q.superseded_at && !q.archived_at && q.status !== "cancelled" && q.status !== "rejected")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const journey = deriveJourney({
    status: row.status,
    roomCount: row.rooms.filter((room) => !room.deleted_at).length,
    quotationStatuses: offer ? [offer.status] : [],
    latestReviewStatus: reviewStatus,
    productionStatus: order?.status ?? null,
    priceMissing,
  });
  const stageLabel = order ? (PRODUCTION_STATUS_LABELS[order.status as ProductionStatus] ?? order.status) : null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    projectType: row.project_type,
    status: row.status,
    siteAddress: row.site_address,
    customer: row.customers
      ? { id: row.customers.id, name: `${row.customers.first_name} ${row.customers.last_name}`, city: row.customers.city }
      : null,
    journey,
    nextStep: describeNextStep(journey, {
      measurementAt: measurementAt ? formatDateTimeSq(measurementAt) : null,
      productionStageLabel: stageLabel,
      installationAt: installation ? formatDateSq(installation.planned_start) : null,
      changeRequested: asksForChange(reviewStatus),
    }),
    productionOrderId: order?.id ?? null,
    installationAt: installation?.planned_start ?? null,
    updatedAt: row.updated_at,
  };
}

/** Next measurement start per project (upcoming only). */
async function nextMeasurements(supabase: Client, projectIds: readonly string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (projectIds.length === 0) return result;
  const { data } = await supabase
    .from("project_appointments")
    .select("project_id, starts_at")
    .eq("kind", "measurement")
    .in("project_id", projectIds)
    .gte("starts_at", new Date().toISOString())
    .order("starts_at");
  for (const row of data ?? []) if (!result.has(row.project_id)) result.set(row.project_id, row.starts_at);
  return result;
}

async function withMeasurements(supabase: Client, rows: OverviewRow[]): Promise<ProjectOverview[]> {
  const ids = rows.map((row) => row.id);
  const [measurements, unpriced] = await Promise.all([nextMeasurements(supabase, ids), projectsAwaitingPrice(supabase, ids)]);
  return rows.map((row) => toOverview(row, measurements.get(row.id) ?? null, unpriced.has(row.id)));
}

export type ProjectOverviewList = { projects: ProjectOverview[]; total: number; pageCount: number; outOfRange: boolean };

export async function listProjectOverviews(
  supabase: Client,
  params: { tab: ProjectTab; q: string; page: number },
): Promise<ProjectOverviewList> {
  const from = (params.page - 1) * PROJECT_OVERVIEW_PAGE_SIZE;
  let query = supabase.from("projects").select(OVERVIEW_SELECT, { count: "exact" });
  query = params.tab === "archived" ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  if (params.tab !== "all" && params.tab !== "archived") query = query.in("status", [...TAB_STATUSES[params.tab]]);
  for (const word of params.q.trim().split(/\s+/).filter(Boolean).slice(0, 4)) {
    const value = ilikeContains(word);
    query = query.or(`name.ilike.${value},code.ilike.${value}`);
  }
  const { data, count, error } = await query
    .order("updated_at", { ascending: false })
    .order("id")
    .range(from, from + PROJECT_OVERVIEW_PAGE_SIZE - 1);

  if (error?.code === "PGRST103") return { projects: [], total: count ?? 0, pageCount: 0, outOfRange: true };
  if (error) throw new Error("Failed to list projects", { cause: error });
  const total = count ?? 0;
  return {
    projects: await withMeasurements(supabase, data as unknown as OverviewRow[]),
    total,
    pageCount: Math.ceil(total / PROJECT_OVERVIEW_PAGE_SIZE),
    outOfRange: false,
  };
}

/** Header counts of the project list: active projects and projects finished since `monthStart` (by last change). */
export async function countProjectSummary(supabase: Client, monthStart: Date): Promise<{ active: number; finishedThisMonth: number }> {
  const [active, finished] = await Promise.all([
    supabase.from("projects").select("id", { count: "exact", head: true }).is("deleted_at", null).in("status", [...TAB_STATUSES.active]),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .in("status", [...TAB_STATUSES.finished])
      .gte("updated_at", monthStart.toISOString()),
  ]);
  if (active.error || finished.error) throw new Error("Failed to count projects", { cause: active.error ?? finished.error });
  return { active: active.count ?? 0, finishedThisMonth: finished.count ?? 0 };
}

/** Active projects (most recently changed first) for the dashboard. */
export async function listActiveProjectOverviews(supabase: Client, limit: number): Promise<{ projects: ProjectOverview[]; total: number }> {
  const { data, count, error } = await supabase
    .from("projects")
    .select(OVERVIEW_SELECT, { count: "exact" })
    .is("deleted_at", null)
    .in("status", [...TAB_STATUSES.active])
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Failed to list active projects", { cause: error });
  return { projects: await withMeasurements(supabase, data as unknown as OverviewRow[]), total: count ?? 0 };
}

/** All projects of one customer, newest first. */
export async function listCustomerProjectOverviews(supabase: Client, customerId: string): Promise<ProjectOverview[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(OVERVIEW_SELECT)
    .eq("customer_id", customerId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Failed to list customer projects", { cause: error });
  return withMeasurements(supabase, data as unknown as OverviewRow[]);
}
