import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";

/** Quotations contain prices and internal costs: admins only (RLS enforces the same). */
export default function QuotationsLayout({ children }: LayoutProps<"/quotations">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={["admin"]}>{children}</RoleGate>
    </Suspense>
  );
}
