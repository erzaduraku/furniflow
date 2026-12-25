import type { Metadata } from "next";
import { Suspense } from "react";

import { StartKitchen } from "@/features/kitchen/components/start-kitchen";
import { WizardSkeleton } from "@/features/kitchen/components/wizard-skeleton";
import { loadKitchenStart } from "@/features/kitchen/queries";

export const metadata: Metadata = { title: "Kuzhina" };

async function Start({ params }: Pick<PageProps<"/projects/[id]/kitchen">, "params">) {
  const { id } = await params;
  const { project, kitchenId } = await loadKitchenStart(id);
  return <StartKitchen project={project} kitchenId={kitchenId} />;
}

/** Step 1 of a project without a kitchen; a project that has one opens it. */
export default function KitchenStartPage({ params }: PageProps<"/projects/[id]/kitchen">) {
  return (
    <Suspense fallback={<WizardSkeleton />}>
      <Start params={params} />
    </Suspense>
  );
}
