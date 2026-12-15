import type { Role } from "@/lib/auth/roles";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  employee: "Employee",
  client: "Client",
};
