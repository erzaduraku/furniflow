import { Suspense, type CSSProperties } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { SidebarAutoCollapse } from "@/components/layout/sidebar-auto-collapse";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  RoleGate,
  SessionSearch,
  SessionSidebar,
  SessionUserMenu,
} from "@/features/auth/components/session-components";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider style={{ "--sidebar-width": "232px" } as CSSProperties}>
      <Suspense fallback={<AppSidebar roles={[]} />}>
        {/* Inside the boundary: collapsing before the streamed sidebar hydrates causes a mismatch. */}
        <SidebarAutoCollapse />
        <SessionSidebar />
      </Suspense>
      <SidebarInset>
        <AppHeader
          search={
            <Suspense fallback={null}>
              <SessionSearch />
            </Suspense>
          }
          userMenu={
            <Suspense fallback={<Skeleton className="h-11 w-24 rounded-xl" />}>
              <SessionUserMenu />
            </Suspense>
          }
        />
        <main className="flex flex-1 flex-col gap-5.5 p-4 md:px-7 md:py-6.5">
          <Suspense fallback={<PageSkeleton />}>
            <RoleGate>{children}</RoleGate>
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
