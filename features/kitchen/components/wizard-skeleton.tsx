import { Skeleton } from "@/components/ui/skeleton";

import { WIZARD_LABELS as L } from "../labels";

export function WizardSkeleton() {
  return (
    <div role="status" aria-label={L.loading}>
      <div className="flex h-17 items-center border-b bg-card px-6 text-lg font-bold text-primary">{L.brand}</div>
      <div className="flex flex-col gap-5 px-6 py-5 lg:flex-row">
        <Skeleton className="h-[640px] rounded-[14px] lg:w-[340px]" />
        <Skeleton className="h-[640px] flex-1 rounded-[14px]" />
      </div>
    </div>
  );
}
