import { Briefcase, Factory, FolderKanban, LayoutDashboard, Receipt, ShieldCheck, Users, type LucideIcon } from "lucide-react";

import { hasAnyRole, type Role } from "@/lib/auth/roles";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Roles that see the item; omit for every signed-in user. Access is still enforced server-side. */
  roles?: readonly Role[];
};

// Add entries here as modules are implemented. Only routes that exist belong in this list.
export const mainNavigation: readonly NavItem[] = [
  { title: "Dashboard", href: "/", icon: LayoutDashboard },
  { title: "Workspace", href: "/workspace", icon: Briefcase, roles: ["admin", "employee"] },
  { title: "Customers", href: "/customers", icon: Users, roles: ["admin", "employee"] },
  { title: "Projects", href: "/projects", icon: FolderKanban, roles: ["admin", "employee"] },
  { title: "Quotations", href: "/quotations", icon: Receipt, roles: ["admin"] },
  { title: "Production", href: "/production", icon: Factory, roles: ["admin", "employee"] },
  { title: "Administration", href: "/admin", icon: ShieldCheck, roles: ["admin"] },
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
