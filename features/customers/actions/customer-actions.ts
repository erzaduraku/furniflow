"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { customerFormSchema, toCustomerInsert, type CustomerFormField } from "../schemas/customer-form";
import type { CustomerActionResult } from "../types";

// Project statuses that still need the customer; archiving is blocked while any exist.
const OPEN_PROJECT_STATUSES = ["draft", "design", "review", "approved", "production"];

const NOT_ALLOWED: CustomerActionResult = { error: "You do not have permission to manage customers." };
const NOT_FOUND: CustomerActionResult = { error: "This customer no longer exists or has been archived." };

/** Server-side authorization; RLS enforces the same rule in the database. */
async function isAdmin(): Promise<boolean> {
  const user = await getCurrentUser();
  return Boolean(user?.isActive && user.roles.includes("admin"));
}

function validate(input: unknown) {
  const parsed = customerFormSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data } as const;

  const fieldErrors: CustomerActionResult["fieldErrors"] = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as CustomerFormField;
    fieldErrors[field] ??= issue.message;
  }
  return { result: { error: "Please correct the highlighted fields.", fieldErrors } } as const;
}

function toActionError(error: PostgrestError): CustomerActionResult {
  switch (error.code) {
    case "23505":
      return { fieldErrors: { email: "Another customer already uses this email address." } };
    case "23514":
      return { error: "Some values are not valid. Please check the form." };
    case "42501":
      return NOT_ALLOWED;
    case "PGRST116":
      return NOT_FOUND;
    default:
      return { error: "The customer could not be saved. Please try again." };
  }
}

export async function createCustomer(input: unknown): Promise<CustomerActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const { data, result } = validate(input);
  if (!data) return result;

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("customers")
    .insert(toCustomerInsert(data))
    .select("id")
    .single();
  if (error) return toActionError(error);

  revalidatePath("/customers");
  redirect(`/customers/${row.id}`);
}

export async function updateCustomer(id: string, input: unknown): Promise<CustomerActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuidSchema.safeParse(id).success) return NOT_FOUND;
  const { data, result } = validate(input);
  if (!data) return result;

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update(data)
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .single();
  if (error) return toActionError(error);

  revalidatePath("/customers");
  redirect(`/customers/${id}`);
}

/** Soft delete: sets `deleted_at`. Projects keep their `customer_id` reference. */
export async function archiveCustomer(id: string): Promise<CustomerActionResult> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!uuidSchema.safeParse(id).success) return NOT_FOUND;

  const supabase = await createClient();
  const { count, error: countError } = await supabase
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", id)
    .is("deleted_at", null)
    .in("status", OPEN_PROJECT_STATUSES);
  if (countError) return { error: "The customer could not be archived. Please try again." };
  if (count) {
    return {
      error: `This customer has ${count} open project${count === 1 ? "" : "s"}. Complete or cancel them before archiving.`,
    };
  }

  const { error } = await supabase
    .from("customers")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .single();
  if (error) return toActionError(error);

  revalidatePath("/customers");
  redirect("/customers");
}
