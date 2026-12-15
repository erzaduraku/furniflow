import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={["admin"]}>{children}</RoleGate>
    </Suspense>
  );
}
