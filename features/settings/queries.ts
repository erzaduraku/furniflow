import "server-only";

import { personName } from "@/features/projects/format";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type SpaceUsage = { databaseBytes: number; storageBytes: number };

/** Database and file storage size (admin only). Null when it cannot be read. */
export async function getSpaceUsage(supabase: Client): Promise<SpaceUsage | null> {
  const { data, error } = await supabase.rpc("admin_space_usage");
  const row = data?.[0];
  if (error || !row) return null;
  return { databaseBytes: row.database_bytes, storageBytes: row.storage_bytes };
}

export type StaffUser = { id: string; name: string; email: string; roles: string[]; active: boolean };

/** Staff accounts (admins and employees) with their roles, active first, then by name. */
export async function listStaffUsers(supabase: Client): Promise<StaffUser[]> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role:roles!inner(key), profile:profiles!user_roles_user_id_fkey(id, full_name, email, is_active)")
    .in("role.key", ["admin", "employee"]);
  if (error) throw new Error("Failed to load staff users", { cause: error });

  const users = new Map<string, StaffUser>();
  for (const row of data) {
    if (!row.profile) continue;
    const user = users.get(row.profile.id) ?? {
      id: row.profile.id,
      name: personName(row.profile),
      email: row.profile.email,
      roles: [],
      active: row.profile.is_active,
    };
    user.roles.push(row.role.key);
    users.set(user.id, user);
  }
  return [...users.values()].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
}
