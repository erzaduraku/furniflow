"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

type Result = { ok: true } | { ok: false; error: string };

// RLS limits updates to the user's own notifications and a trigger allows only `read_at` to change.

export async function markNotificationRead(id: string, read = true): Promise<Result> {
  const user = await getCurrentUser();
  if (!user?.isActive) return { ok: false, error: "Sign in again." };
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Unknown notification." };
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: read ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { ok: false, error: "The notification could not be updated." };
  revalidatePath("/notifications");
  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<Result> {
  const user = await getCurrentUser();
  if (!user?.isActive) return { ok: false, error: "Sign in again." };
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  if (error) return { ok: false, error: "The notifications could not be updated." };
  revalidatePath("/notifications");
  return { ok: true };
}
