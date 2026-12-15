import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";
import { STAFF_ROLES } from "@/lib/auth/roles";

/** Customer directory: admins and employees only. RLS limits employees to their projects' customers. */
export default function CustomersLayout({ children }: LayoutProps<"/customers">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={STAFF_ROLES}>{children}</RoleGate>
    </Suspense>
  );
}
