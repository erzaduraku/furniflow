import type { Metadata } from "next";
import Link from "next/link";

import { DesignDecisionPanel } from "@/features/portal/components/design-decision-panel";
import { BackLink, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { loadPortalProject, whoseKitchen } from "@/features/portal/queries/screen-queries";
import type { DesignDecision } from "@/features/portal/status";
import { moneySq } from "@/features/quotations/labels";
import { formatDateTimeSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

const L = PORTAL.approve;

export const metadata: Metadata = { title: L.title };

export default async function ApprovePage({ params }: PageProps<"/portal/projects/[id]/mirato">) {
  const project = await loadPortalProject((await params).id);
  const { review, offer } = project;
  const supabase = await createClient();
  const { data: decisions, error } = await supabase
    .from("design_approvals")
    .select("id, decision, comment, created_at")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Failed to load the decisions", { cause: error });
  const attached = offer && offer.id === review?.quotationId ? offer : null;

  return (
    <PhoneScreen
      header={
        <>
          <BackLink href={portalHref(project.id, "detajet")} />
          <ScreenTitle title={L.title} hint={whoseKitchen(project, review && PORTAL.version(review.reviewNumber))} />
        </>
      }
    >
      {review?.message && <p className="rounded-card border bg-card p-4 text-sm break-words whitespace-pre-wrap">{review.message}</p>}
      {attached && (
        <PhoneCard title={PORTAL.home.offer}>
          <p className="text-xl font-bold tabular-nums">{moneySq(attached.total, attached.currency)}</p>
          <Link href={`/portal/quotations/${attached.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">
            {PORTAL.home.openOffer}
          </Link>
        </PhoneCard>
      )}
      <PhoneCard>
        {review?.status === "awaiting_approval" ? (
          <DesignDecisionPanel projectId={project.id} reviewId={review.id} reviewNumber={review.reviewNumber} offer={attached ? `${attached.quotationNumber} v${attached.versionNumber}` : null} />
        ) : (
          <p className="text-sm text-muted-foreground">{L.closed}</p>
        )}
      </PhoneCard>
      {decisions.length > 0 && (
        <PhoneCard title={L.earlier}>
          <ul className="space-y-2 text-sm">
            {decisions.map((d) => (
              <li key={d.id}>
                <span className="font-medium">{L.decisions[d.decision as DesignDecision] ?? d.decision}</span> · {formatDateTimeSq(d.created_at)}
                {d.comment && <span className="block break-words text-muted-foreground">{d.comment}</span>}
              </li>
            ))}
          </ul>
        </PhoneCard>
      )}
    </PhoneScreen>
  );
}
