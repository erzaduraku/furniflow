import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";
import { RoleGate } from "@/features/auth/components/session-components";

/** Client portal: clients only. RLS limits every read to projects explicitly shared with the client. */
export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoleGate allowed={["client"]}>{children}</RoleGate>
    </Suspense>
  );
}
