"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { WizardProject } from "../queries";
import { stepPath } from "../steps";
import { KitchenWizard } from "./kitchen-wizard";
import { RoomStep } from "./steps/room-step";
import { WizardSkeleton } from "./wizard-skeleton";

/**
 * Opens the project's kitchen, or step 1 of a new one. Only the first answer counts: saving the new room re-renders the
 * page on the server, which must not move the user away from what they are doing.
 */
export function StartKitchen({ project, kitchenId }: { project: WizardProject; kitchenId: string | null }) {
  const router = useRouter();
  const [existing] = useState(kitchenId);
  useEffect(() => {
    if (existing) router.replace(stepPath(project.id, existing, "dhoma"));
  }, [existing, project.id, router]);

  if (existing) return <WizardSkeleton />;
  return (
    <KitchenWizard project={project} saved={null}>
      <RoomStep />
    </KitchenWizard>
  );
}
