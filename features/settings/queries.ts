import "server-only";

import { untyped } from "@/features/hardware/queries";
import { personName } from "@/features/projects/format";
import { STANDARD_LEG_MM } from "@/lib/kitchen/new-cabinets";
import type { createClient } from "@/lib/supabase/server";

import { byKindAndName } from "./materials";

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

export type SettingsMaterial = { id: string; name: string; category: string; lengthMm: number | null; widthMm: number | null; thicknessMm: number | null };

export async function listMaterials(supabase: Client): Promise<SettingsMaterial[]> {
  const { data, error } = await supabase.from("materials").select("id, name, category, sheet_length_mm, sheet_width_mm, thickness_mm").eq("is_active", true);
  if (error) throw new Error("Failed to load the materials", { cause: error });
  return data.map((m) => ({ id: m.id, name: m.name, category: m.category, lengthMm: m.sheet_length_mm, widthMm: m.sheet_width_mm, thicknessMm: m.thickness_mm })).sort(byKindAndName);
}

/** Legs and edging of new cabinets; `edgeBandingId` null = the 1 mm ABS. */
export type WorkshopStandard = { legHeightMm: number; edgeBandingId: string | null };

export async function getWorkshopStandard(supabase: Client): Promise<WorkshopStandard> {
  const { data, error } = await untyped(supabase).from("workshop_settings").select("default_leg_height_mm, default_edge_banding_id").maybeSingle();
  // 42703: the columns are not there yet, so the standard is what the application always used.
  if (error && error.code !== "42703") throw new Error("Failed to load the workshop standard", { cause: error });
  return { legHeightMm: data?.default_leg_height_mm ?? STANDARD_LEG_MM, edgeBandingId: data?.default_edge_banding_id ?? null };
}
