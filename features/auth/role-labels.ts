import type { Role } from "@/lib/auth/roles";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  employee: "Punëtor",
  client: "Klient",
};
