import type { Metadata } from "next";
import Link from "next/link";

import { designButton } from "@/components/layout/design";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { CallLink, PhoneCard } from "@/features/portal/components/phone/phone-ui";
import { RoomPlanSvg } from "@/features/portal/components/room-plan-svg";
import { describeKitchen, serviceLines } from "@/features/portal/facts";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { listPortalProjects, type PortalListItem } from "@/features/portal/queries/screen-queries";
import { isClosedProject } from "@/features/portal/steps";
import { moneySq } from "@/features/quotations/labels";
import { formatDateSq, formatDayMonthSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

const L = PORTAL.list;

export const metadata: Metadata = { title: L.title };

function ProjectCards({ item, single }: { item: PortalListItem; single: boolean }) {
  const { project, review, room, offer, contact, descriptions, materials } = item;
  const included = room
    ? [
        describeKitchen(room.doc, { projectId: project.id, roomId: room.doc.id, cabinets: room.layout.cabinets.map((c) => c.cabinet), countertops: room.layout.countertops.map((t) => t.countertop), materialDefaults: room.layout.materialDefaults }, PREVIEW_CATALOG, materials),
        ...serviceLines(descriptions),
      ].join(" · ")
    : null;
  return (
    <article className="space-y-3.5">
      <header>
        {!single && <h2 className="text-lg font-semibold break-words">{project.name}</h2>}
        <p className="text-sm text-muted-foreground">{review ? L.sent(review.reviewNumber, formatDayMonthSq(review.publishedAt)) : L.noDesign}</p>
      </header>
      <PhoneCard className="space-y-3 p-3">
        {room && <RoomPlanSvg room={room.doc} layout={room.layout} compact className="max-h-72 w-full rounded-lg" />}
        <Link href={portalHref(project.id, "ec-brenda")} className={designButton("secondary", "w-full")}>
          {L.enter}
        </Link>
      </PhoneCard>
      {included && (
        <PhoneCard title={PORTAL.home.included}>
          <p className="text-sm text-pretty text-muted-foreground">{included}</p>
        </PhoneCard>
      )}
      {offer && (
        <PhoneCard title={PORTAL.home.offer}>
          <p className="text-[22px] leading-tight font-bold tabular-nums">{moneySq(offer.total, offer.currency)}</p>
          <p className="text-sm text-muted-foreground">
            {[offer.taxed && PORTAL.home.vat, offer.validUntil && PORTAL.home.validUntil(formatDateSq(offer.validUntil))].filter(Boolean).join(" · ")}
          </p>
          <a href={`/portal/quotations/${offer.id}/pdf`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">
            {L.pdf}
          </a>
        </PhoneCard>
      )}
      {contact.phone && (
        <p className="text-center text-sm text-muted-foreground">
          {PORTAL.question} <CallLink phone={contact.phone} className="inline-flex min-h-11 items-center font-semibold text-primary" />
        </p>
      )}
      {review && !isClosedProject(project.status) && (
        <div className="flex flex-col gap-2">
          {review.status === "awaiting_approval" && (
            <Link href={portalHref(project.id, "mirato")} className={designButton("primary", "h-13 text-base")}>
              {L.approve}
            </Link>
          )}
          <Link href={portalHref(project.id, "shenim")} className={designButton("secondary")}>
            {L.change}
          </Link>
        </div>
      )}
    </article>
  );
}

export default async function PortalPage() {
  const items = await listPortalProjects();
  const single = items.length === 1;
  return (
    <div className={cn("mx-auto w-full space-y-5", single ? "max-w-lg" : "max-w-5xl")}>
      <h1 className="text-[22px] font-semibold tracking-tight">{items.length > 1 ? L.many : L.title}</h1>
      {items.length === 0 ? (
        <PhoneCard>
          <p className="text-sm text-muted-foreground">{L.empty}</p>
        </PhoneCard>
      ) : (
        <div className={cn("grid gap-8", !single && "md:grid-cols-2")}>
          {items.map((item) => (
            <ProjectCards key={item.project.id} item={item} single={single} />
          ))}
        </div>
      )}
    </div>
  );
}
