import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { hasAnyRole, parseRoles, type Role } from "./roles";
import { LOGIN_PATH, UNAUTHORIZED_PATH } from "./routes";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  isActive: boolean;
  roles: Role[];
};

/**
 * The signed-in user with profile and roles, or null. Cached per request.
 * Uses getClaims(), which verifies the JWT, rather than trusting the session cookie.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  // getClaims() checks token expiry with Date.now(); keep that read out of the prerender.
  await io();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;

  const userId = data.claims.sub;
  const [profileResult, rolesResult] = await Promise.all([
    supabase.from("profiles").select("email, full_name, is_active").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("roles(key)").eq("user_id", userId),
  ]);

  if (profileResult.error) throw new Error("Failed to load profile", { cause: profileResult.error });
  if (rolesResult.error) throw new Error("Failed to load roles", { cause: rolesResult.error });

  const profile = profileResult.data;
  // A valid session without a profile is treated as an account without access, not as signed
  // out: sending it to /login would loop, because the proxy sends signed-in users back home.
  if (!profile) {
    return { id: userId, email: data.claims.email ?? "", fullName: null, isActive: false, roles: [] };
  }

  return {
    id: userId,
    email: profile.email,
    fullName: profile.full_name,
    isActive: profile.is_active,
    roles: parseRoles(rolesResult.data.map((row) => row.roles?.key)),
  };
});

/**
 * Requires a signed-in, active user with at least one of `allowed` roles
 * (or any role when omitted). Redirects otherwise.
 * This gates the UI only: the database enforces the same rules with RLS.
 */
export async function requireUser(allowed?: readonly Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(LOGIN_PATH);
  if (!user.isActive || user.roles.length === 0) redirect(UNAUTHORIZED_PATH);
  if (allowed && !hasAnyRole(user.roles, allowed)) redirect(UNAUTHORIZED_PATH);
  return user;
}
