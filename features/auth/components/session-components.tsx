import type { ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import type { Role } from "@/lib/auth/roles";
import { getCurrentUser, requireUser } from "@/lib/auth/session";

import { UserMenu } from "./user-menu";

// Server components that read the session. Render them inside <Suspense>:
// the session is per-request data and must not block the prerendered shell.

/** Renders children only for an active user with one of `allowed` roles (any role when omitted). */
export async function RoleGate({
  allowed,
  children,
}: {
  allowed?: readonly Role[];
  children: ReactNode;
}) {
  await requireUser(allowed);
  return children;
}

export async function SessionSidebar() {
  const user = await getCurrentUser();
  return <AppSidebar roles={user?.roles ?? []} />;
}

export async function SessionUserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <UserMenu email={user.email} fullName={user.fullName} roles={user.roles} />;
}
