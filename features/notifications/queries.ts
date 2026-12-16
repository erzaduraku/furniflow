import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Tables } from "@/types/database";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

export const NOTIFICATIONS_PAGE_SIZE = 30;

/** Unread count for the signed-in user (RLS: own rows only). Returns 0 when the table is not available yet. */
export async function getUnreadCount(supabase: Client): Promise<number> {
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return error ? 0 : (count ?? 0);
}

export async function listNotifications(supabase: Client, page: number): Promise<{ rows: Tables<"notifications">[]; total: number }> {
  const from = (page - 1) * NOTIFICATIONS_PAGE_SIZE;
  const { data, error, count } = await supabase
    .from("notifications")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + NOTIFICATIONS_PAGE_SIZE - 1);
  if (error) throw new Error("Failed to load notifications", { cause: error });
  return { rows: data ?? [], total: count ?? 0 };
}
