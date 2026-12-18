import type { ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { getUnreadCount } from "@/features/notifications/queries";
import { GlobalSearch } from "@/features/search/components/global-search";
import { hasAnyRole, STAFF_ROLES, type Role } from "@/lib/auth/roles";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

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

/** Global search, for active staff only (clients only see the portal). */
export async function SessionSearch() {
  const user = await getCurrentUser();
  if (!user?.isActive || !hasAnyRole(user.roles, STAFF_ROLES)) return null;
  return <GlobalSearch />;
}

export async function SessionUserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  const unread = user.isActive && user.roles.length > 0 ? await getUnreadCount(await createClient()) : 0;
  return (
    <div className="flex items-center gap-1">
      {user.roles.length > 0 && <NotificationBell unread={unread} />}
      <UserMenu email={user.email} fullName={user.fullName} roles={user.roles} />
    </div>
  );
}
