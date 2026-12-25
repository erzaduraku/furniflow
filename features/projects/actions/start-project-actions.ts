"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ilikeContains } from "@/features/customers/queries/customer-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { zonedLocalToIso } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

import { NEW_PROJECT_LABELS } from "../labels";
import { startProjectSchema, type StartProjectField } from "../schemas/start-project";

export type StartProjectState = { error?: string; fieldErrors?: Partial<Record<StartProjectField, string>> };

export type CustomerHit = { id: string; name: string; city: string | null; projectCount: number };

async function activeAdmin() {
  const user = await getCurrentUser();
  return user?.isActive && user.roles.includes("admin") ? user : null;
}

/** Customer search for "Projekt i ri" (admins only; RLS applies). */
export async function searchCustomersForProject(query: string): Promise<CustomerHit[]> {
  if (!(await activeAdmin())) return [];
  const words = String(query).trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return [];
  const supabase = await createClient();
  let request = supabase.from("customers").select("id, name, city, projects(count)").is("deleted_at", null);
  for (const word of words) {
    const value = ilikeContains(word.slice(0, 50));
    request = request.or(["first_name", "last_name", "email", "phone"].map((column) => `${column}.ilike.${value}`).join(","));
  }
  const { data } = await request.order("name").limit(8);
  return (data ?? []).map((row) => ({ id: row.id, name: row.name, city: row.city, projectCount: row.projects[0]?.count ?? 0 }));
}

/** Creates the customer (if new), the project and the measurement appointment in one transaction. */
export async function startProject(_prev: StartProjectState, formData: FormData): Promise<StartProjectState> {
  if (!(await activeAdmin())) return { error: NEW_PROJECT_LABELS.errors.notAllowed };
  const raw = Object.fromEntries(
    ["customerId", "firstName", "lastName", "phone", "projectType", "address", "measurementDate", "measurementTime"].map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value : undefined];
    }),
  );
  const parsed = startProjectSchema.safeParse({ ...raw, customerId: raw.customerId || null });
  if (!parsed.success) {
    const fieldErrors: StartProjectState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as StartProjectField;
      if (!fieldErrors[field]) fieldErrors[field] = field === "customerId" ? NEW_PROJECT_LABELS.errors.customer : issue.message;
    }
    return { fieldErrors };
  }
  const input = parsed.data;
  const measurementAt = input.measurementDate ? zonedLocalToIso(input.measurementDate, input.measurementTime) : null;
  if (input.measurementDate && !measurementAt) return { fieldErrors: { measurementTime: NEW_PROJECT_LABELS.errors.time } };

  const supabase = await createClient();
  let customerName = `${input.firstName} ${input.lastName}`.trim();
  if (input.customerId) {
    const { data } = await supabase.from("customers").select("name").eq("id", input.customerId).is("deleted_at", null).maybeSingle();
    if (!data) return { fieldErrors: { customerId: NEW_PROJECT_LABELS.errors.customer } };
    customerName = data.name;
  }
  const typeName = NEW_PROJECT_LABELS.types[input.projectType];

  const { data: projectId, error } = await supabase.rpc("start_project", {
    // NULL creates a new customer; the generated type does not mark this argument nullable.
    p_customer_id: input.customerId as string,
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_phone: input.phone,
    p_project_name: NEW_PROJECT_LABELS.defaultName(typeName, customerName).slice(0, 200),
    p_project_type: input.projectType,
    p_site_address: input.address,
    p_measurement_starts_at: measurementAt ?? undefined,
  });
  if (error || !projectId) {
    if (error?.code === "42501") return { error: NEW_PROJECT_LABELS.errors.notAllowed };
    return { error: NEW_PROJECT_LABELS.errors.failed };
  }

  revalidatePath("/projects");
  revalidatePath("/customers");
  revalidatePath("/");
  // A kitchen opens its wizard at step 1; other projects open the hub.
  redirect(input.projectType === "kitchen" ? `/projects/${projectId}/kitchen` : `/projects/${projectId}`);
}
