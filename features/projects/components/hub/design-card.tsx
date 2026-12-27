import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { PREVIEW_CATALOG, findMaterial } from "@/features/furniture/materials/catalog";
import { RoomPlanSvg } from "@/features/portal/components/room-plan-svg";
import { designMaterialIds } from "@/features/portal/snapshot";
import { handleChoiceOf } from "@/lib/hardware/choose";
import { HANDLE_OPTIONS } from "@/lib/hardware/options";
import { cn } from "@/lib/utils";

import { designHref } from "../../hub";
import { HUB_LABELS } from "../../labels";
import type { ProjectHubData } from "../../queries/hub-queries";

/** "Dizajni i miratuar · vN" with a plan thumbnail, the materials line and the changed-after-approval warning. */
export function DesignCard({ projectId, hub }: { projectId: string; hub: ProjectHubData }) {
  const card = hub.designCard;
  const changed = hub.designState?.designChanged ? hub.designState.approvedNumber : null;
  if (!card && changed === null) return null;
  const room = card?.design?.rooms[0];
  const materials = card?.design
    ? designMaterialIds(card.design).map((id) => findMaterial(PREVIEW_CATALOG, id)?.name ?? id)
    : [];
  const handled = card?.design?.rooms.flatMap((r) => r.layout.cabinets).map((c) => c.cabinet).find((c) => handleChoiceOf({ config: c.config }));
  const handle = handled && handleChoiceOf({ config: handled.config });
  const line = [...materials, ...(handle ? [HANDLE_OPTIONS[handle.style].label] : [])];

  return (
    <section aria-labelledby="design-card-title" className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      {changed !== null && (
        <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl bg-attention-soft p-3 text-attention-foreground">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{HUB_LABELS.designChanged.title}</p>
            <p>{HUB_LABELS.designChanged.body(changed)}</p>
          </div>
          <Link href={`/projects/${projectId}/client`} className="inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">
            {HUB_LABELS.designChanged.action}
          </Link>
        </div>
      )}
      {card && (
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-[84px] w-[120px] shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-background">
            {room ? <RoomPlanSvg room={room.doc} layout={room.layout} compact className="h-full w-full" /> : null}
          </div>
          <div className="min-w-[200px] flex-1">
            <h2 id="design-card-title" className="text-[15px] font-semibold">
              {card.status === "approved" ? HUB_LABELS.approvedDesign(card.number) : HUB_LABELS.awaitingDesign(card.number)}
            </h2>
            <p className="text-sm text-muted-foreground">{line.length ? line.join(" · ") : HUB_LABELS.noMaterials}</p>
          </div>
          <Link href={designHref(hub.facts)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-lg bg-card px-4")}>
            {HUB_LABELS.open3d}
          </Link>
        </div>
      )}
    </section>
  );
}
