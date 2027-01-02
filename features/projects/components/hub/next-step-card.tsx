import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { WizardLink } from "@/features/kitchen/components/wizard-link";
import { OrderBlockAlert } from "@/features/production/components/order-block-alert";
import type { OrderBlock } from "@/features/production/queries/preproduction-queries";
import { formatDateSq, formatDateTimeSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { designHref, measureHref } from "../../hub";
import { nextDesignAction, PRODUCTION_STEP } from "../../journey";
import { HUB_LABELS } from "../../labels";
import type { ProjectHubData } from "../../queries/hub-queries";
import { SendToWorkshopForm } from "./send-to-workshop-form";

const N = HUB_LABELS.next;
const PRIMARY = cn(buttonVariants(), "h-[50px] rounded-lg px-5 text-base");
const SECONDARY = cn(buttonVariants({ variant: "outline" }), "h-[50px] rounded-lg bg-card px-5 text-base");

type Props = {
  projectId: string;
  hub: ProjectHubData;
  canEdit: boolean;
  isAdmin: boolean;
  staff: { id: string; name: string }[];
  orderBlock: OrderBlock;
};

function Shell({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <section aria-labelledby="next-step-title" className="flex flex-col gap-3 rounded-xl border-2 border-primary bg-card p-5 sm:p-6">
      <span className="text-[13px] font-semibold tracking-wide text-primary">{HUB_LABELS.nextTitle}</span>
      <h2 id="next-step-title" className="text-[22px] font-semibold">{title}</h2>
      <p className="text-[15px] leading-relaxed text-muted-foreground">{body}</p>
      {children}
    </section>
  );
}

/** ONE "Hapi tjetër" card that changes with the project state. */
export function NextStepCard({ projectId, hub, canEdit, isAdmin, staff, orderBlock }: Props) {
  const { journey, facts } = hub;
  if (journey.cancelled) return <Shell title={N.cancelled.title} body={N.cancelled.body} />;

  const request = hub.clientRequest;
  const replyHref = `/projects/${projectId}/client#change-requests`;

  if (request?.unanswered && journey.current < PRODUCTION_STEP) {
    // A phone note's title starts with the stop of the film it is about; other titles are the client's own words.
    const place = request.about?.includes(" · ") ? request.about.split(" · ")[0] : null;
    return (
      <Shell title={N.changeRequested.title} body={request.words || N.changeRequested.noWords}>
        {place && <p className="text-sm font-medium">{N.changeRequested.about(place)}</p>}
        <div className="flex flex-wrap gap-3">
          <WizardLink href={designHref(facts)} className={PRIMARY}>{N.changeRequested.primary}</WizardLink>
          {request.canReply && <Link href={replyHref} className={SECONDARY}>{N.changeRequested.secondary}</Link>}
        </div>
      </Shell>
    );
  }

  // What else the client or a newer version is waiting for, on any later card.
  const notes = (
    <>
      {hub.newerVersionWaiting !== null && <p className="text-sm font-medium text-attention-foreground">{N.newerWaiting(hub.newerVersionWaiting)}</p>}
      {request && (request.about || request.unanswered) && (
        <p className="text-sm text-attention-foreground">
          {request.about ? N.openRequest(request.about) : `${N.changeRequested.title}: ${request.words || N.changeRequested.noWords}`}{" "}
          {request.canReply && <Link href={replyHref} className="inline-flex min-h-11 items-center font-semibold underline">{N.changeRequested.secondary}</Link>}
        </p>
      )}
    </>
  );

  const action = journey.current === 1 || journey.current === 2 ? nextDesignAction({ isKitchen: Boolean(facts.isKitchen), furnitureCount: facts.furnitureCount, isAdmin, offer: hub.offer }) : null;
  const offerHref = facts.quotation ? `/quotations/${facts.quotation.id}` : null;
  const clientHref = `/projects/${projectId}/client`;

  if (action === "kitchen" && facts.isKitchen) {
    return (
      <Shell title={N.kitchen.title} body={N.kitchen.body}>
        <div className="flex flex-wrap gap-3">
          <WizardLink href={designHref(facts)} className={PRIMARY}>{N.kitchen.primary}</WizardLink>
          {offerHref && <Link href={offerHref} className={SECONDARY}>{N.kitchen.secondary}</Link>}
        </div>
        {notes}
      </Shell>
    );
  }
  if (action === "create_offer") {
    return (
      <Shell title={N.createOffer.title} body={N.createOffer.body}>
        <div className="flex flex-wrap gap-3">
          <Link href={`/quotations/new?project=${projectId}`} className={PRIMARY}>{N.createOffer.primary}</Link>
          <WizardLink href={designHref(facts)} className={SECONDARY}>{N.createOffer.secondary}</WizardLink>
        </div>
        {notes}
      </Shell>
    );
  }
  if ((action === "price" || action === "send") && offerHref) {
    const text = action === "price" ? N.price : N.send;
    // An offer the client already accepted has only the design left to send.
    const primaryHref = action === "send" && hub.offer?.status === "accepted" ? clientHref : offerHref;
    return (
      <Shell title={text.title} body={text.body}>
        <div className="flex flex-wrap gap-3">
          <Link href={primaryHref} className={PRIMARY}>{text.primary}</Link>
          {primaryHref !== clientHref && <Link href={clientHref} className={SECONDARY}>{text.secondary}</Link>}
        </div>
        {notes}
      </Shell>
    );
  }

  switch (journey.current) {
    case 0:
      return (
        <Shell title={N.measure.title} body={facts.measurementAt ? N.measure.bodyAt(formatDateTimeSq(facts.measurementAt)) : N.measure.body}>
          <div className="flex flex-wrap gap-3">
            <WizardLink href={measureHref(facts)} className={PRIMARY}>{N.measure.primary}</WizardLink>
            {canEdit && <Link href={`/calendar?add=${projectId}&kind=measurement`} className={SECONDARY}>{N.measure.secondary}</Link>}
          </div>
          {notes}
        </Shell>
      );
    case 1:
      return (
        <Shell title={N.design.title} body={N.design.body}>
          <div className="flex flex-wrap gap-3">
            <WizardLink href={designHref(facts)} className={PRIMARY}>{N.design.primary}</WizardLink>
          </div>
          {notes}
        </Shell>
      );
    // Reached without a design action only when the client approved a version that has no price yet.
    case 2:
      return (
        <Shell title={N.priceMissing.title} body={N.priceMissing.body}>
          <div>
            <WizardLink href={designHref(facts)} className={SECONDARY}>{N.priceMissing.primary}</WizardLink>
          </div>
          {notes}
        </Shell>
      );
    case 3:
      return (
        <Shell
          title={N.approval.title}
          body={hub.awaitingReview ? N.approval.body(hub.awaitingReview.number, formatDateSq(hub.awaitingReview.publishedAt)) : N.approval.bodyNoReview}
        >
          <div>
            <Link href={`/projects/${projectId}/client`} className={SECONDARY}>{N.approval.primary}</Link>
          </div>
          {notes}
        </Shell>
      );
    case 4:
      if (hub.order) {
        return (
          <Shell title={N.inWorkshop.title} body={N.inWorkshop.body(hub.order.stageLabel)}>
            <div>
              <Link href={`/production/${hub.order.id}`} className={PRIMARY}>{N.inWorkshop.primary}</Link>
            </div>
            {notes}
          </Shell>
        );
      }
      return (
        <Shell title={N.production.title} body={N.production.body}>
          {canEdit ? (
            <>
              <OrderBlockAlert projectId={projectId} block={orderBlock} />
              <SendToWorkshopForm projectId={projectId} staff={staff} cuttingListHref={`/projects/${projectId}/manufacturing`} blocked={orderBlock !== null} />
            </>
          ) : (
            <div>
              <Link href={`/projects/${projectId}/manufacturing`} className={SECONDARY}>{N.production.cuttingList}</Link>
            </div>
          )}
          {notes}
        </Shell>
      );
    case 5:
      return (
        <Shell title={N.installation.title} body={facts.installationAt ? N.installation.bodyAt(formatDateTimeSq(facts.installationAt)) : N.installation.body}>
          {hub.order && (
            <div>
              <Link href={`/production/${hub.order.id}`} className={PRIMARY}>{N.installation.primary}</Link>
            </div>
          )}
          {notes}
        </Shell>
      );
    default:
      return <Shell title={N.done.title} body={N.done.body}>{notes}</Shell>;
  }
}
