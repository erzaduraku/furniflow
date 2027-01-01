"use server";

import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { savedItemsSchema, savedNameSchema } from "@/lib/kitchen/saved-components";
import { createClient } from "@/lib/supabase/server";

import { ADD_LABELS as L } from "./labels";

const isStaff = async () => {
  const user = await getCurrentUser();
  return Boolean(user?.isActive && (user.roles.includes("admin") || user.roles.includes("employee")));
};

/** "Ruaje si komponent": for the whole firm. The firm comes from the session (column default and RLS). */
export async function saveOwnComponent(name: unknown, items: unknown): Promise<{ id: string } | { error: string }> {
  if (!(await isStaff())) return { error: L.notAllowed };
  const input = z.object({ name: savedNameSchema, items: savedItemsSchema }).safeParse({ name, items });
  if (!input.success) return { error: L.saveFailed };
  const { data, error } = await (await createClient()).from("kitchen_components").insert(input.data).select("id").single();
  if (error) return { error: error.code === "23505" ? L.sameName : error.code === "42501" ? L.notAllowed : L.saveFailed };
  return { id: data.id };
}

export async function deleteOwnComponent(id: unknown): Promise<{ ok: true } | { error: string }> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success || !(await isStaff())) return { error: L.notAllowed };
  const { error } = await (await createClient()).from("kitchen_components").delete().eq("id", parsed.data);
  return error ? { error: L.removeFailed } : { ok: true };
}
