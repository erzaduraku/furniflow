import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";
import { STAFF_ROLES } from "@/lib/auth/roles";

/** Employee area: admins and employees. */
export default function WorkspaceLayout({ children }: LayoutProps<"/workspace">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={STAFF_ROLES}>{children}</RoleGate>
    </Suspense>
  );
}
