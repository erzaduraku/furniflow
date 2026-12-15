"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { searchCustomerOptions } from "../queries/project-queries";
import { projectFormSchema, type ProjectFormField, type ProjectFormValues } from "../schemas/project-form";
import { canTransition, isProjectStatus } from "../status";
import type { CustomerOption, ProjectActionResult } from "../types";

const NOT_ALLOWED: ProjectActionResult = { error: "You do not have permission to change this project." };
const NOT_FOUND: ProjectActionResult = { error: "This project no longer exists or has been archived." };
const CONFLICT: ProjectActionResult = {
  error: "This project was changed by someone else while you were editing. Reload the page to see the latest version.",
};

/** Server-side authorization; RLS and database triggers enforce the same rules. */
async function activeStaff(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user?.isActive) return null;
  return user.roles.includes("admin") || user.roles.includes("employee") ? user : null;
}

const isAdmin = (user: CurrentUser | null) => Boolean(user?.roles.includes("admin"));

function validate(input: unknown) {
  const parsed = projectFormSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data } as const;

  const fieldErrors: ProjectActionResult["fieldErrors"] = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as ProjectFormField;
    fieldErrors[field] ??= issue.message;
  }
  return { result: { error: "Please correct the highlighted fields.", fieldErrors } } as const;
}

function toActionError(error: PostgrestError): ProjectActionResult {
  switch (error.code) {
    case "23503":
      return { fieldErrors: { customer_id: "Select an existing customer." } };
    case "23514":
      if (error.message.includes("archived")) return { fieldErrors: { customer_id: "This customer is archived." } };
      if (error.message.includes("assigned")) return { fieldErrors: { assigned_to: "Select an active staff member." } };
      if (error.message.includes("cannot move")) return { fieldErrors: { status: "This status change is not allowed." } };
      return { error: "Some values are not valid. Please check the form." };
    case "40001":
      return CONFLICT;
    case "42501":
      return NOT_ALLOWED;
    case "P0002":
    case "PGRST116":
      return NOT_FOUND;
    default:
      return { error: "The project could not be saved. Please try again." };
  }
}

/** `null` → omitted argument, which the database function maps to NULL. */
const arg = <T>(value: T | null) => value ?? undefined;

function revalidateProject(id: string, customerId?: string) {
  revalidatePath("/projects");
  revalidatePath(`/projects/${id}`);
  if (customerId) revalidatePath(`/customers/${customerId}`);
}

export async function createProject(input: unknown): Promise<ProjectActionResult> {
  const user = await activeStaff();
  if (!isAdmin(user)) return NOT_ALLOWED;
  const { data, result } = validate(input);
  if (!data) return result;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_project", {
    p_customer_id: data.customer_id,
    p_name: data.name,
    p_description: arg(data.description ?? null),
    p_project_type: data.project_type,
    p_status: data.status,
    p_assigned_to: arg(data.assigned_to),
    p_estimated_price: arg(data.estimated_price),
    p_internal_notes: arg(data.internal_notes ?? null),
    p_actual_price: arg(data.actual_price),
  });
  if (error) return toActionError(error);

  revalidateProject(id, data.customer_id);
  redirect(`/projects/${id}?saved=created`);
}

/**
 * Saves the edit form. `expectedUpdatedAt` is the `updated_at` the form was loaded with:
 * the database rejects the save if the project changed since, so nothing is overwritten silently.
 * Non-admins cannot change the assignee or the actual price (also enforced in the database).
 */
export async function updateProject(
  id: string,
  expectedUpdatedAt: string,
  input: unknown,
): Promise<ProjectActionResult> {
  const user = await activeStaff();
  if (!user) return NOT_ALLOWED;
  if (!uuidSchema.safeParse(id).success) return NOT_FOUND;
  const { data, result } = validate(input);
  if (!data) return result;

  const supabase = await createClient();
  const { data: current, error: loadError } = await supabase
    .from("projects")
    .select("status, assigned_to, customer_id")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (loadError) return toActionError(loadError);
  if (!current) return NOT_FOUND;
  if (data.customer_id !== current.customer_id) {
    return { fieldErrors: { customer_id: "The customer of a project cannot be changed." } };
  }
  if (!canTransition(current.status, data.status)) {
    return { fieldErrors: { status: "This status change is not allowed." } };
  }

  const admin = isAdmin(user);
  const values: ProjectFormValues = admin ? data : { ...data, assigned_to: current.assigned_to, actual_price: null };

  const { error } = await supabase.rpc("update_project", {
    p_project_id: id,
    p_expected_updated_at: expectedUpdatedAt,
    p_name: values.name,
    p_description: arg(values.description ?? null),
    p_project_type: values.project_type,
    p_status: values.status,
    p_assigned_to: arg(values.assigned_to),
    p_estimated_price: arg(values.estimated_price),
    p_internal_notes: arg(values.internal_notes ?? null),
    p_actual_price: arg(values.actual_price),
    p_change_note: arg(values.change_note ?? null),
  });
  if (error) return toActionError(error);

  revalidateProject(id, current.customer_id);
  redirect(`/projects/${id}?saved=updated`);
}

/** Quick status change from the details page. Creates a version through the database trigger. */
export async function changeProjectStatus(
  id: string,
  expectedUpdatedAt: string,
  status: string,
): Promise<ProjectActionResult> {
  const user = await activeStaff();
  if (!user) return NOT_ALLOWED;
  if (!uuidSchema.safeParse(id).success) return NOT_FOUND;
  if (!isProjectStatus(status)) return { error: "Unknown status." };

  const supabase = await createClient();
  const { data: current, error: loadError } = await supabase
    .from("projects")
    .select("status, updated_at, customer_id")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (loadError) return toActionError(loadError);
  if (!current) return NOT_FOUND;
  if (current.updated_at !== expectedUpdatedAt) return CONFLICT;
  if (current.status === status) return {};
  if (!canTransition(current.status, status)) return { error: "This status change is not allowed." };

  const { data: updated, error } = await supabase
    .from("projects")
    .update({ status })
    .eq("id", id)
    .eq("updated_at", expectedUpdatedAt)
    .is("deleted_at", null)
    .select("id");
  if (error) return toActionError(error);
  // No row: RLS refused the update (viewer) or the project changed in the meantime.
  if (updated.length === 0) return NOT_ALLOWED;

  revalidateProject(id, current.customer_id);
  return {};
}

/** Soft delete (admins only). Customer reference, versions and audit history are kept. */
export async function archiveProject(id: string): Promise<ProjectActionResult> {
  return setArchived(id, true);
}

/** Restores an archived project (admins only). Blocked while its customer is archived. */
export async function restoreProject(id: string): Promise<ProjectActionResult> {
  return setArchived(id, false);
}

async function setArchived(id: string, archived: boolean): Promise<ProjectActionResult> {
  if (!isAdmin(await activeStaff())) return NOT_ALLOWED;
  if (!uuidSchema.safeParse(id).success) return NOT_FOUND;

  const supabase = await createClient();
  const update = supabase
    .from("projects")
    .update({ deleted_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  const { data, error } = await (archived ? update.is("deleted_at", null) : update.not("deleted_at", "is", null))
    .select("id, customer_id")
    .single();
  if (error) {
    if (error.code === "23514") {
      return { error: "The customer of this project is archived. Restore the customer first." };
    }
    return toActionError(error);
  }

  revalidateProject(id, data.customer_id);
  if (archived) redirect("/projects?view=archived");
  redirect(`/projects/${id}?saved=restored`);
}

/** Customer search for the project form (admins only; RLS applies). */
export async function findCustomers(query: string): Promise<CustomerOption[]> {
  if (!isAdmin(await activeStaff())) return [];
  return searchCustomerOptions(await createClient(), String(query).slice(0, 100));
}
