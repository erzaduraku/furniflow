"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Armchair } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import type { Role } from "@/lib/auth/roles";

import { getNavigationForRoles, isNavItemActive, type NavItem } from "./navigation";

function NavItemButton({ item, isActive }: { item: NavItem; isActive: boolean }) {
  return (
    <SidebarMenuButton tooltip={item.title} isActive={isActive} render={<Link href={item.href} />}>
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

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="FurniFlow" render={<Link href="/" />}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Armchair className="size-4" aria-hidden />
              </span>
              <span className="truncate font-semibold">FurniFlow</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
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
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
