import type { Metadata } from "next";
import { Eye, Image as Picture, MessageSquareText, PanelsTopLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Chip } from "@/components/layout/design";
import { groupPortalAppointments } from "@/features/portal/appointments";
import { AppointmentsCard } from "@/features/portal/components/appointments-card";
import { KitchenFrontSvg } from "@/features/portal/components/kitchen-front-svg";
import { CallLink, footerButton, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { ProjectSteps } from "@/features/portal/components/phone/project-steps";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getDesign } from "@/features/portal/queries/portal-queries";
import { getHeroRender, listPortalNotes, loadAppointments, loadPortalProject, whoseKitchen } from "@/features/portal/queries/screen-queries";
import type { ReviewStatus } from "@/features/portal/status";
import { isClosedProject, projectStep } from "@/features/portal/steps";
import { moneySq } from "@/features/quotations/labels";
import { getPortalWalkin } from "@/features/walkin/queries";
import { pickRoom } from "@/features/walkin/stops";
import { formatDateSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

const L = PORTAL.home;

export const metadata: Metadata = { title: L.title };

function LinkCard({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-21 flex-1 flex-col items-center justify-center gap-1.5 rounded-card border bg-card px-2 py-2.5 text-center text-[13px] leading-tight font-semibold text-balance">
      <span className="text-primary [&_svg]:size-5.5">{icon}</span>
      {children}
    </Link>
  );
}

export default async function PortalDetailsPage({ params, searchParams }: PageProps<"/portal/projects/[id]/detajet">) {
  const { id } = await params;
  const { derguar } = await searchParams;
  const project = await loadPortalProject(id);
  const { review, offer, contact } = project;
  const supabase = await createClient();
  const [design, walkin, notes, appointments] = await Promise.all([
    review ? getDesign(supabase, review.id) : null,
    getPortalWalkin(supabase, project.id),
    listPortalNotes(project.id),
    loadAppointments(project.id),
  ]);
  const hero = walkin?.stillUrls.at(-1) ?? (await getHeroRender(project.id));
  const room = design ? pickRoom(design.rooms) : null;
  const walkHref = portalHref(project.id, "ec-brenda");
  // Without cabinets or a picture there is nothing to walk into, only the plan.
  const canWalk = Boolean(hero || room);
  const waiting = review?.status === "awaiting_approval";
  const open = review && !isClosedProject(project.status);
  const now = new Date();
  const upcoming = appointments ? groupPortalAppointments(appointments, now).upcoming : null;
  const state = review ? `${PORTAL.version(review.reviewNumber)} · ${L.states[review.status as ReviewStatus] ?? review.status}` : null;

  return (
    <PhoneScreen
      header={
        <div className="px-1">
          <Link href="/portal" className="-my-3.5 -ml-1 inline-flex min-h-11 items-center px-1 text-[13px] font-bold text-primary">
            FurniFlow{contact.workshop ? ` · ${contact.workshop}` : ""}
          </Link>
          <ScreenTitle title={L.title} hint={whoseKitchen(project, state)} />
        </div>
      }
      footer={
        open ? (
          <>
            <Link href={portalHref(project.id, "shenim")} className={footerButton("secondary")}>
              {L.change}
            </Link>
            {waiting ? (
              <Link href={portalHref(project.id, "mirato")} className={footerButton()}>
                {L.approve}
              </Link>
            ) : (
              review?.status === "approved" && (
                <Link href={portalHref(project.id, "porosia")} className={footerButton()}>
                  {PORTAL.approve.follow}
                </Link>
              )
            )}
          </>
        ) : undefined
      }
      className="py-3.5"
    >
      {derguar === "1" && (
        <p role="status" className="rounded-card bg-success-soft p-3 text-sm font-medium text-success">
          {PORTAL.notes.sent}
        </p>
      )}

      {review ? (
        <>
          {canWalk && (
            <Link href={walkHref} className="relative block aspect-[16/10] shrink-0 overflow-hidden rounded-lg border bg-[#e9e4db]">
              {hero ? (
                // Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity).
                // eslint-disable-next-line @next/next/no-img-element
                <img src={hero} alt={L.title} className="size-full object-cover" />
              ) : (
                room && <KitchenFrontSvg room={room.doc} layout={room.layout} className="h-[calc(100%-3.25rem)] w-full" />
              )}
              <span className="absolute inset-x-3 bottom-3 flex min-h-12 items-center justify-center gap-2 rounded-lg bg-card text-base font-bold text-primary">
                <Eye className="size-5" aria-hidden />
                {L.enter}
              </span>
            </Link>
          )}
          <nav className="flex gap-2.5" aria-label={L.title}>
            {canWalk && (
              <LinkCard href={walkHref} icon={<Eye aria-hidden />}>
                {L.walk}
              </LinkCard>
            )}
            {walkin && (
              <LinkCard href={portalHref(project.id, "ec-brenda", { pamja: "foto" })} icon={<Picture aria-hidden />}>
                {L.photos(walkin.stillUrls.length)}
              </LinkCard>
            )}
            {design && (
              <LinkCard href={portalHref(project.id, "plani")} icon={<PanelsTopLeft aria-hidden />}>
                {L.plan}
              </LinkCard>
            )}
          </nav>
          {review.message && <p className="rounded-card border bg-card p-4 text-sm break-words whitespace-pre-wrap">{review.message}</p>}
        </>
      ) : (
        <PhoneCard>
          <p className="text-sm text-muted-foreground">{L.noDesign}</p>
        </PhoneCard>
      )}

      <PhoneCard className="px-3 py-3.5">
        <h2 className="mb-3 ml-1 text-[15px] leading-tight font-semibold">{L.where}</h2>
        <ProjectSteps current={projectStep({ status: project.status, reviews: project.reviews, appointments: appointments ?? [] })} />
      </PhoneCard>

      {offer && (
        <PhoneCard className="py-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] leading-tight font-semibold">{L.offer}</h2>
            <p className="text-xl leading-tight font-bold tabular-nums">{moneySq(offer.total, offer.currency)}</p>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">{[offer.taxed && L.vat, offer.validUntil && L.validUntil(formatDateSq(offer.validUntil))].filter(Boolean).join(" · ")}</p>
          <div className="-mb-3 flex flex-wrap gap-x-5 text-[13px] text-primary underline underline-offset-2">
            <a href={`/portal/quotations/${offer.id}/pdf`} className="inline-flex min-h-11 items-center">
              {L.pdf}
            </a>
            <Link href={`/portal/quotations/${offer.id}`} className="inline-flex min-h-11 items-center">
              {L.openOffer}
            </Link>
          </div>
        </PhoneCard>
      )}

      {notes.length > 0 && (
        <Link href={portalHref(project.id, "shenim")} className="flex min-h-13 items-center gap-3 rounded-card border bg-card px-4 text-[15px] font-semibold">
          <MessageSquareText className="size-5 text-primary" aria-hidden />
          <span className="flex-1">
            {PORTAL.notes.earlier} · {notes.length}
          </span>
          {notes.some((n) => n.mine && n.status === "waiting_for_client") && <Chip tone="attention">{PORTAL.notes.statuses.waiting_for_client}</Chip>}
        </Link>
      )}
      {(!upcoming || upcoming.length > 0) && <AppointmentsCard appointments={upcoming} now={now} />}
      {contact.phone && (
        <p className="pb-2 text-center text-sm text-muted-foreground">
          {PORTAL.question} <CallLink phone={contact.phone} className="inline-flex min-h-11 items-center font-semibold text-primary" />
        </p>
      )}
    </PhoneScreen>
  );
}
