"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { STAFF_ROLES, hasAnyRole } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { PREPRODUCTION_LABELS as L } from "../labels";
import { MANUAL_CHECK_ITEMS, PAYMENT_KINDS, PAYMENT_METHODS } from "../preproduction";
import { isMissingSchema } from "../queries/preproduction-db";

export type PreproductionResult = { ok: true } | { ok: false; error: string };

const money = z.string().trim().regex(/^\d{1,9}(\.\d{1,2})?$/, L.errors.amount);
const date = z.iso.date().nullable();
const paymentSchema = z
  .object({ kind: z.enum(PAYMENT_KINDS), percent: money, amount: money.nullable(), dueDate: date, paidDate: date, method: z.enum(PAYMENT_METHODS).nullable() })
  .refine((p) => Number(p.percent) <= 100, L.errors.percent)
  .refine((p) => !p.paidDate || (Number(p.amount) > 0 && p.method !== null), L.errors.paid);

function toError(error: PostgrestError): string {
  if (isMissingSchema(error.code)) return L.notApplied;
  if (error.code === "42501") return L.errors.notAllowed;
  if (error.code === "22023" && error.message.includes("shared")) return L.errors.notShared;
  return L.errors.failed;
}

/** Project editors (admins and leads/designers) of a live project; the database enforces the same. */
async function access(projectId: string) {
  const user = await getCurrentUser();
  if (!user?.isActive || !hasAnyRole(user.roles, STAFF_ROLES) || !uuidSchema.safeParse(projectId).success) return null;
  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project || project.deleted_at) return null;
  const permissions = await getProjectPermissions(supabase, user, project.id);
  if (!permissions.canEdit) return null;
  return { user, permissions, db: supabase };
}

function done(projectId: string, error: PostgrestError | null): PreproductionResult {
  if (error) return { ok: false, error: toError(error) };
  revalidatePath(`/projects/${projectId}/kontrolli`);
  revalidatePath("/production", "layout");
  return { ok: true };
}

export async function setPreproductionCheck(projectId: string, item: string, isDone: boolean): Promise<PreproductionResult> {
  const a = await access(projectId);
  const check = z.enum(MANUAL_CHECK_ITEMS).safeParse(item);
  if (!a || !check.success) return { ok: false, error: L.errors.notAllowed };
  const { error } = await a.db.from("preproduction_checks").upsert({ project_id: projectId, item: check.data, done_at: isDone ? new Date().toISOString() : null }, { onConflict: "project_id,item" });
  return done(projectId, error);
}

export async function requestFromClient(projectId: string, item: string, message: string): Promise<PreproductionResult> {
  const a = await access(projectId);
  const check = z.enum(MANUAL_CHECK_ITEMS).safeParse(item);
  if (!a || !check.success) return { ok: false, error: L.errors.notAllowed };
  const body = message.trim();
  if (!body || body.length > 1000) return { ok: false, error: L.errors.message };
  const { error } = await a.db.rpc("request_from_client", { p_project_id: projectId, p_item: check.data, p_message: body });
  return done(projectId, error);
}

/** Admins only: payments are money, like quotations. */
export async function savePayment(projectId: string, input: unknown): Promise<PreproductionResult> {
  const a = await access(projectId);
  if (!a?.permissions.isAdmin) return { ok: false, error: L.errors.notAllowed };
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? L.errors.failed };
  const p = parsed.data;
  // `numeric` columns take decimal text, so money is never a float; the generated types only know `number`.
  const money = (v: string) => v as unknown as number;
  const { error } = await a.db
    .from("project_payments")
    .upsert({ project_id: projectId, kind: p.kind, percent: money(p.percent), amount: p.amount === null ? null : money(p.amount), due_date: p.dueDate, paid_date: p.paidDate, method: p.method }, { onConflict: "project_id,kind" });
  return done(projectId, error);
}

/** Admins only: lets production start with missing items, never past a pending design change. */
export async function overridePreproduction(projectId: string, reason: string): Promise<PreproductionResult> {
  const a = await access(projectId);
  if (!a?.permissions.isAdmin) return { ok: false, error: L.errors.notAllowed };
  const note = reason.trim();
  if (!note || note.length > 1000) return { ok: false, error: L.errors.reason };
  const { error } = await a.db.from("preproduction_checks").upsert({ project_id: projectId, item: "override", done_at: new Date().toISOString(), note }, { onConflict: "project_id,item" });
  return done(projectId, error);
}
