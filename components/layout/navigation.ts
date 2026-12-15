import { LayoutDashboard, type LucideIcon } from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
};

// Add entries here as modules are implemented. Only routes that exist belong in this list.
export const mainNavigation: readonly NavItem[] = [
  { title: "Dashboard", href: "/", icon: LayoutDashboard },
];

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findNavItem(pathname: string): NavItem | undefined {
  return mainNavigation.find((item) => isNavItemActive(pathname, item.href));
}
