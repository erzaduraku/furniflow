"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { ilikeContains } from "@/features/customers/queries/customer-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { formatTimeSq, zonedLocalToIso } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

import { isDayKey, moveToDay } from "./dates";
import { CALENDAR_LABELS } from "./labels";

const E = CALENDAR_LABELS.errors;

export type CalendarActionResult = { ok: true } | { ok: false; error: string };
export type ProjectOption = { id: string; name: string; code: string };

async function activeStaff() {
  const user = await getCurrentUser();
  return user?.isActive && (user.roles.includes("admin") || user.roles.includes("employee")) ? user : null;
}

function revalidate(projectId: string) {
  revalidatePath("/calendar");
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/");
}

const appointmentSchema = z.object({
  projectId: z.uuid({ error: E.project }),
  kind: z.enum(["measurement", "meeting", "installation"]),
  date: z.string().refine(isDayKey, E.date),
  time: z.string().regex(/^\d{2}:\d{2}$/, E.date),
  durationMinutes: z.coerce.number().int().min(15, E.duration).max(480, E.duration),
  assigneeId: z.union([z.literal(""), z.uuid()]).default(""),
  notes: z.string().trim().max(2000).default(""),
  status: z.enum(["scheduled", "done", "cancelled"]).default("scheduled"),
});

export type AppointmentInput = z.input<typeof appointmentSchema>;

function toRow(input: z.output<typeof appointmentSchema>) {
  const startsAt = zonedLocalToIso(input.date, input.time);
  if (!startsAt) return null;
  return {
    kind: input.kind,
    starts_at: startsAt,
    ends_at: new Date(new Date(startsAt).getTime() + input.durationMinutes * 60_000).toISOString(),
    assignee: input.assigneeId || null,
    notes: input.notes || null,
    status: input.status,
  };
}

function errorFor(code: string | undefined): string {
  return code === "42501" ? E.notAllowed : E.failed;
}

export async function createAppointment(input: AppointmentInput): Promise<CalendarActionResult> {
  if (!(await activeStaff())) return { ok: false, error: E.notAllowed };
  const parsed = appointmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? E.failed };
  const row = toRow(parsed.data);
  if (!row) return { ok: false, error: E.date };
  const supabase = await createClient();
  const { error } = await supabase.from("project_appointments").insert({ ...row, project_id: parsed.data.projectId });
  if (error) return { ok: false, error: errorFor(error.code) };
  revalidate(parsed.data.projectId);
  return { ok: true };
}

export async function updateAppointment(id: string, input: AppointmentInput): Promise<CalendarActionResult> {
  if (!(await activeStaff()) || !z.uuid().safeParse(id).success) return { ok: false, error: E.notAllowed };
  const parsed = appointmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? E.failed };
  const row = toRow(parsed.data);
  if (!row) return { ok: false, error: E.date };
  const supabase = await createClient();
  // RLS: only project editors; the project of an appointment cannot change (trigger).
  const { data, error } = await supabase.from("project_appointments").update(row).eq("id", id).select("id");
  if (error) return { ok: false, error: errorFor(error.code) };
  if (!data?.length) return { ok: false, error: E.notAllowed };
  revalidate(parsed.data.projectId);
  return { ok: true };
}

/** Drag-and-drop: same local time and duration on another day. The database notifies the client. */
export async function moveAppointment(id: string, day: string): Promise<CalendarActionResult> {
  if (!(await activeStaff()) || !z.uuid().safeParse(id).success || !isDayKey(day)) return { ok: false, error: E.failed };
  const supabase = await createClient();
  const { data: current } = await supabase.from("project_appointments").select("project_id, starts_at, ends_at").eq("id", id).maybeSingle();
  if (!current) return { ok: false, error: E.notAllowed };
  const moved = moveToDay(
    formatTimeSq(current.starts_at),
    new Date(current.ends_at).getTime() - new Date(current.starts_at).getTime(),
    day,
    zonedLocalToIso,
  );
  if (!moved) return { ok: false, error: E.failed };
  const { data, error } = await supabase
    .from("project_appointments")
    .update({ starts_at: moved.startsAt, ends_at: moved.endsAt })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: errorFor(error.code) };
  if (!data?.length) return { ok: false, error: E.notAllowed };
  revalidate(current.project_id);
  return { ok: true };
}

export async function deleteAppointment(id: string): Promise<CalendarActionResult> {
  if (!(await activeStaff()) || !z.uuid().safeParse(id).success) return { ok: false, error: E.notAllowed };
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_appointments").delete().eq("id", id).select("project_id");
  if (error) return { ok: false, error: errorFor(error.code) };
  if (!data?.length) return { ok: false, error: E.notAllowed };
  revalidate(data[0]!.project_id);
  return { ok: true };
}

/** Project search for the appointment form (RLS: the user's visible projects). */
export async function searchCalendarProjects(query: string): Promise<ProjectOption[]> {
  if (!(await activeStaff())) return [];
  const words = String(query).trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return [];
  const supabase = await createClient();
  let request = supabase.from("projects").select("id, name, code").is("deleted_at", null);
  for (const word of words) {
    const value = ilikeContains(word.slice(0, 50));
    request = request.or(`name.ilike.${value},code.ilike.${value}`);
  }
  const { data } = await request.order("updated_at", { ascending: false }).limit(8);
  return data ?? [];
}
