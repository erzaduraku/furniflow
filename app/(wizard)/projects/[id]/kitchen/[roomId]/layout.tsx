import type { ReactNode } from "react";
import { Suspense } from "react";

import { KitchenWizard } from "@/features/kitchen/components/kitchen-wizard";
import { WizardSkeleton } from "@/features/kitchen/components/wizard-skeleton";
import { loadKitchen } from "@/features/kitchen/queries";

type Params = LayoutProps<"/projects/[id]/kitchen/[roomId]">["params"];

async function Kitchen({ params, children }: { params: Params; children: ReactNode }) {
  const { id, roomId } = await params;
  const { project, ...saved } = await loadKitchen(id, roomId);
  return (
    <KitchenWizard project={project} saved={saved}>
      {children}
    </KitchenWizard>
  );
}

export default function KitchenLayout({ params, children }: LayoutProps<"/projects/[id]/kitchen/[roomId]">) {
  return (
    <Suspense fallback={<WizardSkeleton />}>
      <Kitchen params={params}>{children}</Kitchen>
    </Suspense>
  );
}
