import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BackLink, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { RoomPlanSvg } from "@/features/portal/components/room-plan-svg";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getDesign } from "@/features/portal/queries/portal-queries";
import { loadPortalProject, whoseKitchen } from "@/features/portal/queries/screen-queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: PORTAL.home.plan };

export default async function PlanPage({ params }: PageProps<"/portal/projects/[id]/plani">) {
  const project = await loadPortalProject((await params).id);
  const home = portalHref(project.id, "detajet");
  const design = project.review ? await getDesign(await createClient(), project.review.id) : null;
  if (!project.review || !design) redirect(home);

  return (
    <PhoneScreen
      header={
        <>
          <BackLink href={home} />
          <ScreenTitle title={PORTAL.home.plan} hint={whoseKitchen(project, PORTAL.version(project.review.reviewNumber))} />
        </>
      }
    >
      {design.rooms.map((room) => (
        <PhoneCard key={room.doc.id} title={design.rooms.length > 1 ? room.doc.name : undefined}>
          <RoomPlanSvg room={room.doc} layout={room.layout} className="h-auto w-full" />
          {room.furniture.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">{PORTAL.plan.boxes}</h3>
              <ul className="divide-y text-sm">
                {room.furniture.map((f) => (
                  <li key={f.id} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">{f.name}</span>
                    <span className="shrink-0 text-measure tabular-nums">
                      {f.widthMm} × {f.heightMm} × {f.depthMm}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">{PORTAL.plan.units}</p>
            </>
          )}
        </PhoneCard>
      ))}
    </PhoneScreen>
  );
}
