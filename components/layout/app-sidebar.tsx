"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Armchair, Plus } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { NAV_LABELS } from "@/features/shell/labels";
import type { Role } from "@/lib/auth/roles";

import { getNavigationForRoles, isNavItemActive, type NavItem } from "./navigation";

function NavItemButton({ item, isActive }: { item: NavItem; isActive: boolean }) {
  return (
    <SidebarMenuButton
      tooltip={item.title}
      isActive={isActive}
      className="h-11 text-[0.95rem] data-active:font-semibold"
      render={<Link href={item.href} aria-current={isActive ? "page" : undefined} />}
    >
      <item.icon aria-hidden />
      <span>{item.title}</span>
    </SidebarMenuButton>
  );
}

function ActiveNavItemButton({ item }: { item: NavItem }) {
  const pathname = usePathname();
  return <NavItemButton item={item} isActive={isNavItemActive(pathname, item.href)} />;
}

export function AppSidebar({ roles }: { roles: readonly Role[] }) {
  const items = getNavigationForRoles(roles);
  // Only admins may create projects (RLS: projects and customers are admin-insert).
  const canCreateProject = roles.includes("admin");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="FurniFlow" render={<Link href="/" aria-label="FurniFlow" />}>
              <span className="hidden size-8 shrink-0 group-data-[collapsible=icon]:flex items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Armchair className="size-4" aria-hidden />
              </span>
              <span className="truncate text-xl font-bold text-primary group-data-[collapsible=icon]:hidden">FurniFlow</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu aria-label={NAV_LABELS.mainNavigation}>
              {items.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <Suspense fallback={<NavItemButton item={item} isActive={false} />}>
                    <ActiveNavItemButton item={item} />
                  </Suspense>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {canCreateProject && (
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="lg"
                  tooltip={NAV_LABELS.newProject}
                  className="h-11 justify-center rounded-lg bg-primary font-semibold text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
                  render={<Link href="/projects/new" />}
                >
                  <Plus aria-hidden />
                  <span>{NAV_LABELS.newProject}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarRail aria-label={NAV_LABELS.toggleSidebar} title={NAV_LABELS.toggleSidebar} />
    </Sidebar>
  );
}
