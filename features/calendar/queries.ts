import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import type { CalendarEvent } from "./types";

type Client = SupabaseClient<Database>;

/** Appointments and production installations overlapping [from, to), with RLS (staff-only appointments). */
export async function loadCalendarEvents(supabase: Client, fromIso: string, toIso: string): Promise<CalendarEvent[]> {
  const [appointments, installations] = await Promise.all([
    supabase
      .from("project_appointments")
      .select("id, kind, project_id, starts_at, ends_at, status, notes, assignee, projects!inner(name, deleted_at)")
      .is("projects.deleted_at", null)
      .lt("starts_at", toIso)
      .gt("ends_at", fromIso)
      .order("starts_at")
      .limit(500),
    supabase
      .from("installations")
      .select("id, planned_start, planned_end, status, production_orders!inner(id, project_id, projects!inner(name, deleted_at))")
      .neq("status", "cancelled")
      .lt("planned_start", toIso)
      .gt("planned_end", fromIso)
      .order("planned_start")
      .limit(500),
  ]);
  if (appointments.error) throw new Error("Failed to load appointments", { cause: appointments.error });

  const events: CalendarEvent[] = [
    ...appointments.data.map((row) => ({
      key: `a-${row.id}`,
      source: "appointment" as const,
      id: row.id,
      kind: row.kind,
      projectId: row.project_id,
      projectName: row.projects.name,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
      notes: row.notes,
      assigneeId: row.assignee,
      orderId: null,
    })),
    ...(installations.data ?? [])
      .filter((row) => !row.production_orders.projects.deleted_at)
      .map((row) => ({
        key: `i-${row.id}`,
        source: "installation" as const,
        id: row.id,
        kind: "installation",
        projectId: row.production_orders.project_id,
        projectName: row.production_orders.projects.name,
        startsAt: row.planned_start,
        endsAt: row.planned_end,
        status: row.status === "completed" ? "done" : "scheduled",
        notes: null,
        assigneeId: null,
        orderId: row.production_orders.id,
      })),
  ];
  return events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Project ids the user may edit appointments for (admins: all; employees: lead/designer memberships). */
export async function editableProjectIds(supabase: Client, userId: string, isAdmin: boolean): Promise<"all" | string[]> {
  if (isAdmin) return "all";
  const { data } = await supabase.from("project_members").select("project_id").eq("user_id", userId).in("member_role", ["lead", "designer"]);
  return (data ?? []).map((row) => row.project_id);
}
