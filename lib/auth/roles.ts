import { z } from "zod";

export const ROLES = ["admin", "employee", "client"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

export const STAFF_ROLES = ["admin", "employee"] as const satisfies readonly Role[];

/** Keeps only known role keys; anything unexpected from the database is ignored. */
export function parseRoles(keys: readonly unknown[]): Role[] {
  const roles = new Set<Role>();
  for (const key of keys) {
    const parsed = roleSchema.safeParse(key);
    if (parsed.success) roles.add(parsed.data);
  }
  return ROLES.filter((role) => roles.has(role));
}

export function hasAnyRole(userRoles: readonly Role[], allowed: readonly Role[]): boolean {
  return allowed.some((role) => userRoles.includes(role));
}
