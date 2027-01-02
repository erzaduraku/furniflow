import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { PRODUCTION_STAGE_GROUPS } from "@/features/production/status";
import { latestReviewStatus } from "@/features/projects/journey";
import { projectsAwaitingPrice } from "@/features/projects/queries/price-queries";
import { formatDateSq, formatDateTimeSq, localDayKey } from "@/lib/format/date-sq";
import type { Database } from "@/types/database";

import type { TodoInput } from "./todo";

type Client = SupabaseClient<Database>;

// Reads use the caller's session: RLS limits employees to their projects and hides quotations from them.

const NEW_REQUEST_STATUSES = ["submitted", "under_review"];
const OPEN_REQUEST_STATUSES = [...NEW_REQUEST_STATUSES, "in_progress"];
const MEASUREMENT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
const EXPIRY_WINDOW_DAYS = 3;
const MAX_STATE_CHECKS = 50;

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type AwaitingApproval = { projectId: string; projectName: string; version: number; publishedAt: string };

export async function loadTodoInput(supabase: Client, isAdmin: boolean, now: Date): Promise<TodoInput & { awaitingApproval: AwaitingApproval[] }> {
  const today = localDayKey(now);
  const [reviews, requests, measurements, ready, expiring] = await Promise.all([
    supabase
      .from("design_reviews")
      .select("project_id, review_number, status, published_at, decided_at, projects!inner(name, deleted_at, production_orders(status))")
      .in("status", ["approved", "awaiting_approval", "changes_requested", "rejected"])
      .is("projects.deleted_at", null)
      .order("review_number", { ascending: false })
      .limit(500),
    supabase
      .from("change_requests")
      .select("id, project_id, title, status, created_at, projects!inner(name, deleted_at)")
      .in("status", OPEN_REQUEST_STATUSES)
      .is("projects.deleted_at", null)
      .order("created_at")
      .limit(200),
    supabase
      .from("project_appointments")
      .select("id, project_id, starts_at, projects!inner(name, deleted_at)")
      .eq("kind", "measurement")
      .is("projects.deleted_at", null)
      .gte("starts_at", now.toISOString())
      .lte("starts_at", new Date(now.getTime() + MEASUREMENT_WINDOW_MS).toISOString())
      .order("starts_at")
      .limit(20),
    isAdmin
      ? supabase
          .from("quotations")
          .select("id, quotation_number, version_number, updated_at, projects!inner(name, deleted_at)")
          .in("status", ["draft", "pending_approval"])
          .eq("pricing_complete", true)
          .is("superseded_at", null)
          .is("archived_at", null)
          .is("projects.deleted_at", null)
          .order("updated_at")
          .limit(20)
      : null,
    isAdmin
      ? supabase
          .from("quotations")
          .select("id, quotation_number, version_number, valid_until, projects!inner(name, deleted_at)")
          .in("status", ["sent", "viewed"])
          .is("superseded_at", null)
          .is("archived_at", null)
          .is("projects.deleted_at", null)
          .gte("valid_until", today)
          .lte("valid_until", addDays(today, EXPIRY_WINDOW_DAYS))
          .order("valid_until")
          .limit(20)
      : null,
  ]);

  // Latest review per project decides: approved → production order (unless the design changed since), awaiting → list.
  const latest = new Map<string, NonNullable<typeof reviews.data>[number]>();
  for (const review of reviews.data ?? []) if (!latest.has(review.project_id)) latest.set(review.project_id, review);
  const approved = [...latest.values()].filter((review) => review.status === "approved").slice(0, MAX_STATE_CHECKS);
  // Bounded: one design-state check per approved project (workshop-sized data).
  const states = await Promise.all(approved.map((review) => supabase.rpc("project_design_state", { p_project_id: review.project_id })));

  // Approved without a price: the admin is asked for the offer, not for the order.
  const unpriced = await projectsAwaitingPrice(supabase, approved.map((review) => review.project_id));
  // A price already sent is the client's to answer: nothing for the admin to do.
  const sent =
    isAdmin && unpriced.size > 0
      ? await supabase.from("quotations").select("project_id").in("project_id", [...unpriced]).in("status", ["sent", "viewed"]).is("superseded_at", null)
      : null;
  const answering = new Set((sent?.data ?? []).map((row) => row.project_id));
  const approvedWithoutOrder: TodoInput["approvedWithoutOrder"] = [];
  const designChanged: TodoInput["designChanged"] = [];
  approved.forEach((review, index) => {
    if (states[index]?.data?.[0]?.design_changed) {
      designChanged.push({ projectId: review.project_id, projectName: review.projects.name, version: review.review_number, decidedAt: review.decided_at ?? review.published_at });
      return;
    }
    const orders = review.projects.production_orders.filter((order) => order.status !== "cancelled");
    if (orders.length === 0) {
      const needsOffer = unpriced.has(review.project_id);
      // The price is the admin's to type.
      if (needsOffer && (!isAdmin || answering.has(review.project_id))) return;
      approvedWithoutOrder.push({ projectId: review.project_id, projectName: review.projects.name, decidedAt: review.decided_at ?? review.published_at, needsOffer });
    }
  });
  const awaitingApproval: AwaitingApproval[] = [...latest.values()]
    .filter((review) => {
      const own = (requests.data ?? []).filter((request) => request.project_id === review.project_id);
      return latestReviewStatus([review], own) === "awaiting_approval";
    })
    .map((review) => ({ projectId: review.project_id, projectName: review.projects.name, version: review.review_number, publishedAt: review.published_at }))
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));

  return {
    awaitingApproval,
    designChanged,
    approvedWithoutOrder,
    quotationsReady: (ready?.data ?? []).map((row) => ({
      id: row.id,
      number: `${row.quotation_number} · v${row.version_number}`,
      projectName: row.projects.name,
      updatedAt: row.updated_at,
    })),
    openRequests: (requests.data ?? []).filter((row) => NEW_REQUEST_STATUSES.includes(row.status)).slice(0, 20).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      projectName: row.projects.name,
      title: row.title,
      createdAt: row.created_at,
    })),
    measurementsSoon: (measurements.data ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      projectName: row.projects.name,
      startsAt: row.starts_at,
      when: formatDateTimeSq(row.starts_at),
    })),
    expiringQuotations: (expiring?.data ?? []).map((row) => ({
      id: row.id,
      number: `${row.quotation_number} · v${row.version_number}`,
      projectName: row.projects.name,
      validUntil: row.valid_until ?? "",
      date: row.valid_until ? formatDateSq(row.valid_until) : "",
    })),
  };
}

export type WorkshopWeek = {
  groups: { key: string; label: string; count: number }[];
  nextInstallation: { projectId: string; projectName: string; when: string } | null;
};

export async function loadWorkshopWeek(supabase: Client, now: Date): Promise<WorkshopWeek> {
  const [orders, installation] = await Promise.all([
    supabase.from("production_orders").select("status").not("status", "in", "(completed,cancelled)").limit(1000),
    supabase
      .from("installations")
      .select("planned_start, production_orders!inner(project_id, projects!inner(name))")
      .in("status", ["planned", "in_progress"])
      .gte("planned_end", now.toISOString())
      .order("planned_start")
      .limit(1)
      .maybeSingle(),
  ]);
  const counts = new Map<string, number>();
  for (const order of orders.data ?? []) counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
  const next = installation.data;
  return {
    groups: PRODUCTION_STAGE_GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      count: group.stages.reduce((sum, stage) => sum + (counts.get(stage) ?? 0), 0),
    })),
    nextInstallation: next
      ? {
          projectId: next.production_orders.project_id,
          projectName: next.production_orders.projects.name,
          when: formatDateTimeSq(next.planned_start),
        }
      : null,
  };
}

export type UpcomingEvent = {
  key: string;
  kind: "measurement" | "meeting" | "installation";
  projectId: string;
  projectName: string;
  startsAt: string;
  when: string;
};

/** Next appointments and installations, merged and sorted (installations come from production, not duplicated). */
export async function loadUpcomingEvents(supabase: Client, now: Date, limit: number): Promise<UpcomingEvent[]> {
  const [appointments, installations] = await Promise.all([
    supabase
      .from("project_appointments")
      .select("id, kind, project_id, starts_at, projects!inner(name, deleted_at)")
      .is("projects.deleted_at", null)
      .gte("ends_at", now.toISOString())
      .order("starts_at")
      .limit(limit),
    supabase
      .from("installations")
      .select("id, planned_start, production_orders!inner(project_id, projects!inner(name))")
      .in("status", ["planned", "in_progress"])
      .gte("planned_end", now.toISOString())
      .order("planned_start")
      .limit(limit),
  ]);
  const events: UpcomingEvent[] = [
    ...(appointments.data ?? []).map((row) => ({
      key: `a-${row.id}`,
      kind: row.kind as UpcomingEvent["kind"],
      projectId: row.project_id,
      projectName: row.projects.name,
      startsAt: row.starts_at,
      when: formatDateTimeSq(row.starts_at),
    })),
    ...(installations.data ?? []).map((row) => ({
      key: `i-${row.id}`,
      kind: "installation" as const,
      projectId: row.production_orders.project_id,
      projectName: row.production_orders.projects.name,
      startsAt: row.planned_start,
      when: formatDateTimeSq(row.planned_start),
    })),
  ];
  return events.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, limit);
}
