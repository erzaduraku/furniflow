import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NoteBoard } from "@/features/portal/components/phone/note-board";
import { BackLink, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { SentNotes } from "@/features/portal/components/phone/sent-notes";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getHeroRender, listPortalNotes, loadPortalProject } from "@/features/portal/queries/screen-queries";
import { isClosedProject } from "@/features/portal/steps";
import { STOP_TITLES } from "@/features/walkin/labels";
import { getPortalWalkin } from "@/features/walkin/queries";
import { STOP_KEYS } from "@/features/walkin/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: PORTAL.notes.title };

export default async function NotePage({ params, searchParams }: PageProps<"/portal/projects/[id]/shenim">) {
  const { id } = await params;
  const { ndalesa } = await searchParams;
  const project = await loadPortalProject(id);
  const home = portalHref(project.id, "detajet");
  const notes = await listPortalNotes(project.id);

  if (isClosedProject(project.status)) {
    return (
      <PhoneScreen
        header={
          <>
            <BackLink href={home} />
            <ScreenTitle title={PORTAL.notes.title} />
          </>
        }
      >
        <PhoneCard>
          <p className="text-sm text-muted-foreground">{PORTAL.notes.closed}</p>
        </PhoneCard>
        <SentNotes notes={notes} projectId={project.id} />
      </PhoneScreen>
    );
  }

  const walkin = await getPortalWalkin(await createClient(), project.id);
  const reviewId = walkin?.reviewId ?? project.review?.id;
  if (!reviewId) redirect(home);
  // From "Detajet" there is no stop: the picture is the whole kitchen.
  const asked = STOP_KEYS.find((key) => key === ndalesa);
  const stop = asked ?? "overview";
  const picture = walkin ? walkin.stillUrls[walkin.data.stops.findIndex((s) => s.key === stop)] : await getHeroRender(project.id);

  return (
    <NoteBoard
      projectId={project.id}
      reviewId={reviewId}
      stop={walkin ? STOP_TITLES[stop] : null}
      picture={picture ?? null}
      backHref={asked ? portalHref(project.id, "ec-brenda", { ndalesa: asked }) : home}
      sentHref={portalHref(project.id, "detajet", { derguar: "1" })}
    >
      <SentNotes notes={notes} projectId={project.id} />
    </NoteBoard>
  );
}
