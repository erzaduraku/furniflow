import { Suspense, type CSSProperties } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { PageSkeleton } from "@/components/layout/page-skeleton";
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
        <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
          <Suspense fallback={<PageSkeleton />}>
            <RoleGate>{children}</RoleGate>
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
