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
  useSidebar,
} from "@/components/ui/sidebar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { NAV_LABELS } from "@/features/shell/labels";
import type { Role } from "@/lib/auth/roles";

import { getNavigationForRoles, isNavItemActive, type NavItem } from "./navigation";

function NavItemButton({ item, isActive }: { item: NavItem; isActive: boolean }) {
  return (
    <SidebarMenuButton
      tooltip={item.title}
      isActive={isActive}
      className="h-11 gap-2.5 rounded-lg px-3 text-[15px] font-medium text-ink-2 group-data-[collapsible=icon]:p-1.5! data-active:font-semibold [&_svg]:size-5"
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
  const { isMobile, openMobile, setOpenMobile } = useSidebar();

  const content = (
    <>
      <SidebarHeader className="px-3.5 py-3 group-data-[collapsible=icon]:px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="FurniFlow" className="h-11 px-3" render={<Link href="/" aria-label="FurniFlow" />}>
              <span className="hidden size-8 shrink-0 group-data-[collapsible=icon]:flex items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Armchair className="size-4" aria-hidden />
              </span>
              <span className="truncate text-xl font-bold text-primary group-data-[collapsible=icon]:hidden">FurniFlow</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="px-3.5 py-0 group-data-[collapsible=icon]:px-2">
          <SidebarGroupContent>
            <SidebarMenu aria-label={NAV_LABELS.mainNavigation} className="gap-1">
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
          <SidebarGroup className="px-3.5 pt-4.5 pb-3.5 group-data-[collapsible=icon]:px-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="lg"
                  tooltip={NAV_LABELS.newProject}
                  className="h-11.5 justify-center rounded-lg bg-primary text-[15px] font-semibold text-primary-foreground group-data-[collapsible=icon]:p-1.5! [&_svg]:size-4.5 hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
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
    </>
  );

  // shadcn's phone menu has an English title for screen readers.
  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent side="left" showCloseButton={false} onClick={(e) => (e.target as Element).closest("a") && setOpenMobile(false)} className="data-[side=left]:w-72 gap-0 bg-sidebar p-0 text-sidebar-foreground">
          <SheetTitle className="sr-only">{NAV_LABELS.mainNavigation}</SheetTitle>
          {content}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Sidebar collapsible="icon">
      {content}
      <SidebarRail aria-label={NAV_LABELS.toggleSidebar} title={NAV_LABELS.toggleSidebar} />
    </Sidebar>
  );
}
