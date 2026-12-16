import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";
import { STAFF_ROLES } from "@/lib/auth/roles";

/** Production: admins and employees. RLS limits employees to orders of their projects and work assigned to them. */
export default function ProductionLayout({ children }: LayoutProps<"/production">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={STAFF_ROLES}>{children}</RoleGate>
    </Suspense>
  );
}
