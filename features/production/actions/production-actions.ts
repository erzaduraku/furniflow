"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { ensureManufacturing } from "@/features/manufacturing/queries/ensure";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { STAFF_ROLES, hasAnyRole } from "@/lib/auth/roles";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { dbMessageSq } from "@/lib/i18n/db-messages";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { getProductionOrder } from "../queries/production-queries";
import {
  installationSchema,
  productionOrderCreateSchema,
  productionOrderUpdateSchema,
  productionStatusSchema,
  taskSchema,
  taskStatusSchema,
} from "../schemas";
import { canTransitionProduction } from "../status";

export type ProductionActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NOT_ALLOWED = "Nuk ke leje ta ndryshosh këtë porosi prodhimi.";
const NOT_FOUND = "Kjo porosi prodhimi nuk ekziston më.";
const CONFLICT = "Këtë e ndryshoi dikush tjetër. Rifresko faqen për të parë versionin e fundit.";

async function activeStaff(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user?.isActive && hasAnyRole(user.roles, STAFF_ROLES) ? user : null;
}

function toError(error: PostgrestError): string {
  switch (error.code) {
    case "42501":
      return NOT_ALLOWED;
    case "23P01":
      return "Një anëtar i ekipit të montimit është i zënë në këtë orar.";
    case "23514":
      return dbMessageSq(error.message, "Disa vlera nuk janë të vlefshme.");
    default:
      return "Ndryshimi nuk u ruajt. Provo përsëri.";
  }
}

const firstIssue = (issues: { message: string }[]) => issues[0]?.message ?? "Kontrollo formularin.";

function revalidate(orderId?: string) {
  revalidatePath("/production");
  if (orderId) revalidatePath(`/production/${orderId}`);
}

/** Loads the order and whether the user manages it (admin or project lead/designer) or is its assignee. */
async function loadAccess(orderId: string) {
  const user = await activeStaff();
  if (!user) return { error: NOT_ALLOWED } as const;
  const supabase = await createClient();
  const order = await getProductionOrder(supabase, orderId);
  if (!order?.project) return { error: NOT_FOUND } as const;
  const permissions = await getProjectPermissions(supabase, user, order.project.id);
  return { supabase, user, order, canManage: permissions.isAdmin || permissions.canEdit } as const;
}

// ------------------------------------------------------------------------------------------------------ orders

/**
 * Production order for an approved project, tied to the project's current manufacturing snapshot (latest, matching the
 * current design, no blocking errors). The database checks the same rules and records the snapshot's project version.
 */
export async function createProductionOrder(input: unknown): Promise<ProductionActionResult<{ id: string }>> {
  const user = await activeStaff();
  if (!user) return { ok: false, error: NOT_ALLOWED };
  const parsed = productionOrderCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const v = parsed.data;

  const supabase = await createClient();
  const project = await getProject(supabase, v.projectId);
  if (!project || project.deleted_at) return { ok: false, error: "Projekti nuk u gjet ose është arkivuar." };
  const permissions = await getProjectPermissions(supabase, user, project.id);
  if (!permissions.isAdmin && !permissions.canEdit) return { ok: false, error: NOT_ALLOWED };
  if (project.status !== "approved" && project.status !== "in_production") return { ok: false, error: "Projekti duhet të miratohet para se të nisë prodhimi." };

  const made = await ensureManufacturing(supabase, project);
  if (!made.ok) return made;
  const freshness = await getSnapshotFreshness(supabase, project);
  if (!freshness.usable || !freshness.snapshot) return { ok: false, error: freshness.reason ?? "Të dhënat e prodhimit mungojnë." };

  const { data, error } = await supabase
    .from("production_orders")
    .insert({
      project_id: project.id,
      quotation_id: v.quotationId,
      manufacturing_snapshot_id: freshness.snapshot.id,
      // Filled from the snapshot by the database; sent for the typed insert.
      source_input_hash: freshness.snapshot.inputHash,
      source_project_version: freshness.snapshot.projectVersion,
      priority: v.priority,
      planned_start_date: v.plannedStartDate,
      planned_completion_date: v.plannedCompletionDate,
      assigned_to: v.assignedTo,
      notes: v.notes ?? null,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: toError(error) };
  revalidate();
  revalidatePath(`/projects/${project.id}`);
  return { ok: true, id: data.id };
}

export async function updateProductionOrder(orderId: string, expectedUpdatedAt: string, input: unknown): Promise<ProductionActionResult> {
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  if (!access.canManage) return { ok: false, error: NOT_ALLOWED };
  const parsed = productionOrderUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const v = parsed.data;
  const { data, error } = await access.supabase
    .from("production_orders")
    .update({ priority: v.priority, planned_start_date: v.plannedStartDate, planned_completion_date: v.plannedCompletionDate, assigned_to: v.assignedTo, notes: v.notes ?? null })
    .eq("id", orderId)
    .eq("updated_at", expectedUpdatedAt)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: toError(error) };
  if (!data) return { ok: false, error: CONFLICT };
  revalidate(orderId);
  return { ok: true };
}

/** Moves the order one stage (or cancels it). Managers and the order's assignee may do this. */
export async function changeProductionStatus(orderId: string, expectedUpdatedAt: string, to: string): Promise<ProductionActionResult> {
  const status = productionStatusSchema.safeParse(to);
  if (!status.success) return { ok: false, error: "Faza nuk u gjet." };
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  const { order, user, supabase } = access;
  if (!access.canManage && order.assigned_to !== user.id) return { ok: false, error: NOT_ALLOWED };
  if (!canTransitionProduction(order.status, status.data)) return { ok: false, error: "Ky ndryshim i fazës nuk lejohet." };
  if (status.data === "completed" && order.tasks.some((t) => t.status !== "done" && t.status !== "cancelled"))
    return { ok: false, error: "Kryej ose anulo të gjitha detyrat para se ta përfundosh porosinë." };

  const { data, error } = await supabase.from("production_orders").update({ status: status.data }).eq("id", orderId).eq("updated_at", expectedUpdatedAt).select("id").maybeSingle();
  if (error) return { ok: false, error: toError(error) };
  if (!data) return { ok: false, error: CONFLICT };
  revalidate(orderId);
  return { ok: true };
}

// ------------------------------------------------------------------------------------------------------ tasks

export async function createProductionTask(orderId: string, input: unknown): Promise<ProductionActionResult> {
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  if (!access.canManage) return { ok: false, error: NOT_ALLOWED };
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const v = parsed.data;
  const { error } = await access.supabase.from("production_tasks").insert({
    production_order_id: orderId,
    title: v.title,
    description: v.description ?? null,
    stage: v.stage,
    assigned_to: v.assignedTo,
    priority: v.priority,
    planned_start_date: v.plannedStartDate,
    due_date: v.dueDate,
    notes: v.notes ?? null,
    created_by: access.user.id,
  });
  if (error) return { ok: false, error: toError(error) };
  revalidate(orderId);
  return { ok: true };
}

export async function updateProductionTask(orderId: string, taskId: string, expectedUpdatedAt: string, input: unknown): Promise<ProductionActionResult> {
  if (!uuidSchema.safeParse(taskId).success) return { ok: false, error: "Detyra nuk u gjet." };
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  if (!access.canManage) return { ok: false, error: NOT_ALLOWED };
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const v = parsed.data;
  const { data, error } = await access.supabase
    .from("production_tasks")
    .update({ title: v.title, description: v.description ?? null, stage: v.stage, assigned_to: v.assignedTo, priority: v.priority, planned_start_date: v.plannedStartDate, due_date: v.dueDate, notes: v.notes ?? null })
    .eq("id", taskId)
    .eq("production_order_id", orderId)
    .eq("updated_at", expectedUpdatedAt)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: toError(error) };
  if (!data) return { ok: false, error: CONFLICT };
  revalidate(orderId);
  return { ok: true };
}

/** Status and notes of a task: managers, or the employee the task is assigned to. */
export async function updateTaskProgress(orderId: string, taskId: string, status: string, notes?: string | null): Promise<ProductionActionResult> {
  const parsedStatus = taskStatusSchema.safeParse(status);
  if (!parsedStatus.success || !uuidSchema.safeParse(taskId).success) return { ok: false, error: "Statusi i detyrës nuk është i vlefshëm." };
  if (notes !== undefined && notes !== null && notes.length > 5000) return { ok: false, error: "Shënimet janë shumë të gjata." };
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  const task = access.order.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, error: "Detyra nuk u gjet." };
  if (!access.canManage && task.assigned_to !== access.user.id) return { ok: false, error: NOT_ALLOWED };

  const update: { status: typeof parsedStatus.data; notes?: string | null } = { status: parsedStatus.data };
  if (notes !== undefined) update.notes = notes?.trim() || null;
  const { error } = await access.supabase.from("production_tasks").update(update).eq("id", taskId).eq("production_order_id", orderId);
  if (error) return { ok: false, error: toError(error) };
  revalidate(orderId);
  return { ok: true };
}

export async function deleteProductionTask(orderId: string, taskId: string): Promise<ProductionActionResult> {
  if (!uuidSchema.safeParse(taskId).success) return { ok: false, error: "Detyra nuk u gjet." };
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  if (!access.canManage) return { ok: false, error: NOT_ALLOWED };
  const { error } = await access.supabase.from("production_tasks").delete().eq("id", taskId).eq("production_order_id", orderId);
  if (error) return { ok: false, error: toError(error) };
  revalidate(orderId);
  return { ok: true };
}

// ------------------------------------------------------------------------------------------------------ installation

/** Creates or updates the installation of an order and its team in one transaction (conflicts are rejected). */
export async function scheduleInstallation(orderId: string, input: unknown): Promise<ProductionActionResult> {
  const access = await loadAccess(orderId);
  if ("error" in access) return { ok: false, error: access.error as string };
  if (!access.canManage) return { ok: false, error: NOT_ALLOWED };
  if (access.order.status === "cancelled") return { ok: false, error: "Porosia e prodhimit është anuluar." };
  const parsed = installationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const v = parsed.data;
  const { error } = await access.supabase.rpc("schedule_installation", {
    p_production_order_id: orderId,
    p_installation: {
      planned_start: v.plannedStart,
      planned_end: v.plannedEnd,
      address: v.address,
      contact_name: v.contactName ?? null,
      contact_phone: v.contactPhone ?? null,
      contact_email: v.contactEmail ?? null,
      status: v.status,
      notes: v.notes ?? null,
    },
    p_team: [...new Set(v.team)],
  });
  if (error) return { ok: false, error: toError(error) };
  revalidate(orderId);
  return { ok: true };
}
