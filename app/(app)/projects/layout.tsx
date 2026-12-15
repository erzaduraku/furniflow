import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";
import { STAFF_ROLES } from "@/lib/auth/roles";

/** Project management: admins and employees only. Clients never reach these screens; RLS limits employees to their projects. */
export default function ProjectsLayout({ children }: LayoutProps<"/projects">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={STAFF_ROLES}>{children}</RoleGate>
    </Suspense>
  );
}
