import type { Metadata } from "next";
import Link from "next/link";

import { designButton } from "@/components/layout/design";
import { signOut } from "@/features/auth/actions";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { getUnreadCount } from "@/features/notifications/queries";
import { KitchenFrontSvg } from "@/features/portal/components/kitchen-front-svg";
import { CallLink, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { describeKitchen, serviceLines } from "@/features/portal/facts";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { listPortalProjects, type PortalListItem } from "@/features/portal/queries/screen-queries";
import { isClosedProject } from "@/features/portal/steps";
import { moneySq } from "@/features/quotations/labels";
import { HEADER_LABELS } from "@/features/shell/labels";
import { formatDateSq, formatDayMonthSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

const L = PORTAL.list;

export const metadata: Metadata = { title: L.title };

const sentLine = ({ review }: PortalListItem) => (review ? L.sent(review.reviewNumber, formatDayMonthSq(review.publishedAt)) : L.noDesign);

/** Approve and ask for a change, while the project still takes them. */
function actionsOf({ project, review }: PortalListItem) {
  if (!review || isClosedProject(project.status)) return undefined;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {review.status === "awaiting_approval" && (
        <Link href={portalHref(project.id, "mirato")} className={designButton("primary", "h-13 text-base")}>
          {L.approve}
        </Link>
      )}
      <Link href={portalHref(project.id, "shenim")} className={designButton("secondary")}>
        {L.change}
      </Link>
    </div>
  );
}

function ProjectCards({ item }: { item: PortalListItem }) {
  const { project, review, room, offer, contact, descriptions, materials } = item;
  const included = room
    ? [
        describeKitchen(room.doc, { projectId: project.id, roomId: room.doc.id, cabinets: room.layout.cabinets.map((c) => c.cabinet), countertops: room.layout.countertops.map((t) => t.countertop), materialDefaults: room.layout.materialDefaults }, PREVIEW_CATALOG, materials),
        ...serviceLines(descriptions),
      ].join(" · ")
    : null;
  return (
    <>
      <PhoneCard className="flex flex-col gap-2.5 p-3">
        {room && <KitchenFrontSvg room={room.doc} layout={room.layout} className="h-auto w-full rounded-lg" />}
        <Link href={portalHref(project.id, review && room ? "ec-brenda" : "detajet")} className={designButton("secondary", "h-11 w-full")}>
          {review && room ? L.enter : L.details}
        </Link>
      </PhoneCard>
      {included && (
        <PhoneCard>
          <h2 className="mb-2 text-base leading-tight font-semibold">{PORTAL.home.included}</h2>
          <p className="text-sm text-pretty text-muted-foreground">{included}</p>
        </PhoneCard>
      )}
      {offer && (
        <PhoneCard>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base leading-tight font-semibold">{PORTAL.home.offer}</h2>
            <p className="text-[22px] leading-tight font-bold tabular-nums">{moneySq(offer.total, offer.currency)}</p>
          </div>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {[offer.taxed && PORTAL.home.vat, offer.validUntil && PORTAL.home.validUntil(formatDateSq(offer.validUntil))].filter(Boolean).join(" · ")}
          </p>
          <a href={`/portal/quotations/${offer.id}/pdf`} className="-mb-3 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-2">
            {L.pdf}
          </a>
        </PhoneCard>
      )}
      {contact.phone && (
        <CallLink phone={contact.phone} className="flex min-h-11 items-center justify-center text-center text-sm text-primary underline underline-offset-2">
          {PORTAL.question} {PORTAL.callWorkshop}
        </CallLink>
      )}
    </>
  );
}

export default async function PortalPage() {
  const [items, unread] = await Promise.all([listPortalProjects(), createClient().then(getUnreadCount)]);
  const only = items.length === 1 ? items[0] : null;
  return (
    <PhoneScreen
      header={
        <div className="flex items-start justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-[13px] leading-tight font-bold text-primary">FurniFlow</p>
            <ScreenTitle title={items.length > 1 ? L.many : L.title} hint={only ? sentLine(only) : undefined} size="text-[22px]" />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <NotificationBell unread={unread} />
            <form action={signOut}>
              <button type="submit" className="-mr-2 min-h-11 rounded-lg px-2 text-[13px] font-semibold text-muted-foreground">
                {HEADER_LABELS.signOut}
              </button>
            </form>
          </div>
        </div>
      }
      footer={only ? actionsOf(only) : undefined}
    >
      {items.length === 0 && (
        <PhoneCard>
          <p className="text-sm text-muted-foreground">{L.empty}</p>
        </PhoneCard>
      )}
      {only && <ProjectCards item={only} />}
      {items.length > 1 &&
        items.map((item) => (
          <article key={item.project.id} className="flex flex-col gap-3.5 not-last:mb-4 not-last:border-b not-last:pb-6">
            <header>
              <h2 className="text-lg leading-tight font-semibold break-words">{item.project.name}</h2>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{sentLine(item)}</p>
            </header>
            <ProjectCards item={item} />
            {actionsOf(item)}
          </article>
        ))}
    </PhoneScreen>
  );
}
