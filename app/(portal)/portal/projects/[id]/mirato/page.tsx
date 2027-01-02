import type { Metadata } from "next";
import { Check } from "lucide-react";
import Link from "next/link";

import { approvalBlock } from "@/features/portal/approval";
import { KitchenFrontSvg } from "@/features/portal/components/kitchen-front-svg";
import { ApproveForm } from "@/features/portal/components/phone/approve-form";
import { BackLink, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getDesign } from "@/features/portal/queries/portal-queries";
import { getHeroRender, loadPortalProject, whoseKitchen } from "@/features/portal/queries/screen-queries";
import type { DesignDecision } from "@/features/portal/status";
import { moneySq } from "@/features/quotations/labels";
import { isTotalItem } from "@/features/quotations/manual";
import { getPortalWalkin } from "@/features/walkin/queries";
import { pickRoom } from "@/features/walkin/stops";
import { formatDateSq, formatDateTimeSq, formatDayMonthSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

const L = PORTAL.approve;

export const metadata: Metadata = { title: L.title };

export default async function ApprovePage({ params }: PageProps<"/portal/projects/[id]/mirato">) {
  const project = await loadPortalProject((await params).id);
  const { review, offer } = project;
  const supabase = await createClient();
  const awaiting = review?.status === "awaiting_approval";
  const attached = offer && offer.id === review?.quotationId ? offer : null;

  const [decisions, design, walkin, lines] = await Promise.all([
    supabase.from("design_approvals").select("id, decision, comment, created_at").eq("project_id", project.id).order("created_at", { ascending: false }),
    awaiting && review ? getDesign(supabase, review.id) : null,
    awaiting ? getPortalWalkin(supabase, project.id) : null,
    awaiting && attached ? supabase.from("quotation_items").select("description, source_reference").eq("quotation_id", attached.id).order("position") : null,
  ]);
  if (decisions.error ?? lines?.error) throw new Error("Failed to load the approval", { cause: decisions.error ?? lines?.error });
  const picture = awaiting ? (walkin?.stillUrls.at(-1) ?? (await getHeroRender(project.id))) : null;
  const room = design ? pickRoom(design.rooms) : null;
  // The total line is the price itself, shown below the list.
  const included = (lines?.data ?? []).filter((i) => !isTotalItem({ sourceReference: i.source_reference }));
  const block = review ? approvalBlock(review, offer, new Date().toISOString().slice(0, 10)) : null;

  return (
    <PhoneScreen
      header={
        <>
          <BackLink href={portalHref(project.id, "detajet")} />
          <ScreenTitle title={L.title} hint={whoseKitchen(project, null)} />
        </>
      }
      className="gap-3 py-3.5"
    >
      {review && awaiting ? (
        <>
          <PhoneCard className="flex items-center gap-3 p-3">
            {picture ? (
              // Signed, short-lived storage URL: plain <img>.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture} alt={PORTAL.front} className="h-16 w-23 shrink-0 rounded-md object-cover" />
            ) : (
              room && <KitchenFrontSvg room={room.doc} layout={room.layout} className="h-16 w-23 shrink-0" />
            )}
            <div>
              <p className="text-[15px] font-semibold">{L.version(review.reviewNumber)}</p>
              <p className="text-[13px] text-muted-foreground">{L.sentOn(formatDayMonthSq(review.publishedAt))}</p>
            </div>
          </PhoneCard>
          {review.message && <p className="rounded-card border bg-card p-4 text-sm break-words whitespace-pre-wrap">{review.message}</p>}
          {attached ? (
            <PhoneCard>
              {included.length > 0 && (
                <>
                  <h2 className="mb-2.5 text-[15px] font-semibold">{L.included}</h2>
                  <ul className="mb-3 space-y-2 border-b pb-3 text-sm">
                    {included.map((i) => (
                      <li key={i.description} className="flex gap-2.5 break-words">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        {i.description}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-semibold">{L.total}</span>
                <span className="text-xl font-bold tabular-nums">{moneySq(attached.total, attached.currency)}</span>
              </div>
              {attached.validUntil && <p className="mt-1 text-[13px] text-muted-foreground">{PORTAL.home.validUntil(formatDateSq(attached.validUntil))}</p>}
              <Link href={`/portal/quotations/${attached.id}`} className="-mb-2.5 inline-flex min-h-11 items-center text-[13px] font-semibold text-primary">
                {PORTAL.home.openOffer}
              </Link>
            </PhoneCard>
          ) : (
            !review.quotationId && <p className="rounded-card border bg-attention-soft p-4 text-sm text-pretty text-attention-foreground">{L.priceLater}</p>
          )}
          {block ? (
            <p role="alert" className="rounded-card border bg-attention-soft p-4 text-sm text-pretty text-attention-foreground">
              {block === "expired" && offer?.validUntil ? L.expired(formatDateSq(offer.validUntil)) : block === "rejected" ? L.rejected : L.changed}
            </p>
          ) : (
            <ApproveForm projectId={project.id} reviewId={review.id} hasOffer={Boolean(review.quotationId)} />
          )}
        </>
      ) : (
        <>
          <PhoneCard>
            <p className="text-sm text-muted-foreground">{L.closed}</p>
            {review?.status === "approved" && (
              <Link href={portalHref(project.id, "porosia")} className="-mb-2.5 inline-flex min-h-11 items-center text-sm font-semibold text-primary">
                {L.follow}
              </Link>
            )}
          </PhoneCard>
          {decisions.data && decisions.data.length > 0 && (
            <PhoneCard title={L.earlier}>
              <ul className="space-y-2 text-sm">
                {decisions.data.map((d) => (
                  <li key={d.id}>
                    <span className="font-medium">{L.decisions[d.decision as DesignDecision] ?? d.decision}</span> · {formatDateTimeSq(d.created_at)}
                    {d.comment && <span className="block break-words text-muted-foreground">{d.comment}</span>}
                  </li>
                ))}
              </ul>
            </PhoneCard>
          )}
        </>
      )}
    </PhoneScreen>
  );
}
