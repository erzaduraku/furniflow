import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { RoleGate } from "@/features/auth/components/session-components";

/** The client's phone screens: no sidebar, no staff tools. RLS limits every read to projects shared with the client. */
export default function PortalProjectLayout({ children }: LayoutProps<"/portal/projects/[id]">) {
  return (
    <Suspense fallback={<PortalSkeleton />}>
      <RoleGate allowed={["client"]}>{children}</RoleGate>
    </Suspense>
  );
}

function PortalSkeleton() {
  return (
    <div className="mx-auto w-full max-w-lg space-y-4 p-4">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="aspect-[16/10] w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
