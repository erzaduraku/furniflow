import { CalendarDays, Factory, FolderKanban, FolderOpen, House, Settings, Users, type LucideIcon } from "lucide-react";

import { NAV_LABELS } from "@/features/shell/labels";
import { hasAnyRole, type Role } from "@/lib/auth/roles";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Roles that see the item; omit for every signed-in user. Access is still enforced server-side. */
  roles?: readonly Role[];
};

// Add entries here as modules are implemented. Only routes that exist belong in this list.
// Quotations (/quotations), notifications (/notifications) and the old workspace (/workspace) stay
// reachable from the project hub and the header bell, but are not in the sidebar.
export const mainNavigation: readonly NavItem[] = [
  { title: NAV_LABELS.home, href: "/", icon: House, roles: ["admin", "employee"] },
  { title: NAV_LABELS.portal, href: "/portal", icon: FolderOpen, roles: ["client"] },
  { title: NAV_LABELS.projects, href: "/projects", icon: FolderKanban, roles: ["admin", "employee"] },
  { title: NAV_LABELS.customers, href: "/customers", icon: Users, roles: ["admin", "employee"] },
  { title: NAV_LABELS.calendar, href: "/calendar", icon: CalendarDays, roles: ["admin", "employee"] },
  { title: NAV_LABELS.production, href: "/production", icon: Factory, roles: ["admin", "employee"] },
  { title: NAV_LABELS.settings, href: "/admin", icon: Settings, roles: ["admin"] },
];

export function getNavigationForRoles(roles: readonly Role[]): NavItem[] {
  return mainNavigation.filter((item) => !item.roles || hasAnyRole(roles, item.roles));
}

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findNavItem(pathname: string): NavItem | undefined {
  return mainNavigation.find((item) => isNavItemActive(pathname, item.href));
}
