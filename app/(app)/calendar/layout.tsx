import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";
import { STAFF_ROLES } from "@/lib/auth/roles";

/** Calendar: admins and employees only. */
export default function CalendarLayout({ children }: LayoutProps<"/calendar">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={STAFF_ROLES}>{children}</RoleGate>
    </Suspense>
  );
}
