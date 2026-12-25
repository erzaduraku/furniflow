import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { formatDateSq, formatDateTimeSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { designHref, measureHref } from "../../hub";
import { HUB_LABELS } from "../../labels";
import type { ProjectHubData } from "../../queries/hub-queries";
import { SendToWorkshopForm } from "./send-to-workshop-form";

const N = HUB_LABELS.next;
const PRIMARY = cn(buttonVariants(), "h-[50px] rounded-xl px-5 text-base");
const SECONDARY = cn(buttonVariants({ variant: "outline" }), "h-[50px] rounded-xl bg-card px-5 text-base");

type Props = {
  projectId: string;
  hub: ProjectHubData;
  canEdit: boolean;
  isAdmin: boolean;
  staff: { id: string; name: string }[];
};

function Shell({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <section aria-labelledby="next-step-title" className="flex flex-col gap-3 rounded-[14px] border-2 border-primary bg-card p-5 sm:p-6">
      <span className="text-[13px] font-semibold tracking-wide text-primary">{HUB_LABELS.nextTitle}</span>
      <h2 id="next-step-title" className="text-[22px] font-semibold">{title}</h2>
      <p className="text-[15px] leading-relaxed text-muted-foreground">{body}</p>
      {children}
    </section>
  );
}

/** ONE "Hapi tjetër" card that changes with the project state. */
export function NextStepCard({ projectId, hub, canEdit, isAdmin, staff }: Props) {
  const { journey, facts } = hub;
  if (journey.cancelled) return <Shell title={N.cancelled.title} body={N.cancelled.body} />;

  switch (journey.current) {
    case 0:
      return (
        <Shell title={N.measure.title} body={facts.measurementAt ? N.measure.bodyAt(formatDateTimeSq(facts.measurementAt)) : N.measure.body}>
          <div className="flex flex-wrap gap-3">
            <Link href={measureHref(facts)} className={PRIMARY}>{N.measure.primary}</Link>
            {canEdit && <Link href={`/calendar?add=${projectId}&kind=measurement`} className={SECONDARY}>{N.measure.secondary}</Link>}
          </div>
        </Shell>
      );
    case 1:
      return (
        <Shell title={N.design.title} body={N.design.body}>
          <div className="flex flex-wrap gap-3">
            <Link href={designHref(facts)} className={PRIMARY}>{N.design.primary}</Link>
            {isAdmin && <Link href={`/quotations/new?project=${projectId}`} className={SECONDARY}>{N.design.secondary}</Link>}
          </div>
        </Shell>
      );
    case 2:
      return (
        <Shell title={N.quotation.title} body={N.quotation.body}>
          <div className="flex flex-wrap gap-3">
            {facts.quotation && <Link href={`/quotations/${facts.quotation.id}`} className={PRIMARY}>{N.quotation.primary}</Link>}
            <Link href={`/projects/${projectId}/client`} className={facts.quotation ? SECONDARY : PRIMARY}>{N.quotation.secondary}</Link>
          </div>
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
        </Shell>
      );
    case 4:
      if (hub.order) {
        return (
          <Shell title={N.inWorkshop.title} body={N.inWorkshop.body(hub.order.stageLabel)}>
            <div>
              <Link href={`/production/${hub.order.id}`} className={PRIMARY}>{N.inWorkshop.primary}</Link>
            </div>
          </Shell>
        );
      }
      return (
        <Shell title={N.production.title} body={N.production.body}>
          {canEdit ? (
            <SendToWorkshopForm projectId={projectId} staff={staff} cuttingListHref={`/projects/${projectId}/manufacturing`} />
          ) : (
            <div>
              <Link href={`/projects/${projectId}/manufacturing`} className={SECONDARY}>{N.production.cuttingList}</Link>
            </div>
          )}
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
        </Shell>
      );
    default:
      return <Shell title={N.done.title} body={N.done.body} />;
  }
}
