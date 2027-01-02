import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SIGNATURE_BOX } from "@/features/portal/approval";
import { KitchenFrontSvg } from "@/features/portal/components/kitchen-front-svg";
import { ProjectTimeline } from "@/features/portal/components/project-timeline";
import { PublishReviewForm, RecordDecisionForm } from "@/features/portal/components/staff/review-panel";
import { SendCard } from "@/features/portal/components/staff/send-card";
import { SharingPanel } from "@/features/portal/components/staff/sharing-panel";
import { StaffChangeRequests } from "@/features/portal/components/staff/staff-change-requests";
import { QUOTATION_RESPONSE_LABELS, SEND_LABELS, STAFF_PORTAL } from "@/features/portal/labels";
import { PUBLISHABLE_STATUSES } from "@/features/portal/queries/publishable";
import { getSendCard } from "@/features/portal/queries/send-queries";
import { getClientPortalOverview } from "@/features/portal/queries/client-management-queries";
import { decisionLabel, OPEN_CHANGE_REQUEST_STATUSES, type QuotationResponse, reviewStatusLabel } from "@/features/portal/status";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { formatDateTime } from "@/features/projects/format";
import { kitchenPath } from "@/features/kitchen/steps";
import { isKitchenProject } from "@/features/projects/hub";
import { asksForChange, latestReviewStatus } from "@/features/projects/journey";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { shownStatus } from "@/features/projects/status";
import { getWalkinStatus } from "@/features/walkin/queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const L = STAFF_PORTAL;

export const metadata: Metadata = { title: L.title };

export default async function ProjectClientPage({ params }: PageProps<"/projects/[id]/client">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const permissions = await getProjectPermissions(supabase, user, project.id);
  const [overview, timeline, filmStatus, send] = await Promise.all([
    getClientPortalOverview(supabase, project.id, permissions.isAdmin),
    supabase.rpc("project_timeline", { p_project_id: project.id }),
    permissions.canEdit && !project.deleted_at ? getWalkinStatus(supabase, project.id) : null,
    permissions.isAdmin && !project.deleted_at ? getSendCard(supabase, project.id) : null,
  ]);
  const state = overview.designState;
  const latest = overview.reviews[0];
  const awaiting = latest?.status === "awaiting_approval" ? latest : null;
  // A request from the phone leaves the version "awaiting": the badges must not say the client is still deciding.
  const asks = asksForChange(
    latestReviewStatus(
      overview.reviews.map((r) => ({ status: r.status, review_number: r.reviewNumber, published_at: r.publishedAt })),
      overview.changeRequests,
    ),
  );
  const archived = Boolean(project.deleted_at);
  const canPublish = permissions.canEdit && !archived && PUBLISHABLE_STATUSES.has(project.status);
  const disabledReason = !permissions.canEdit
    ? L.cannotPublish.role
    : archived
      ? L.cannotPublish.archived
      : !PUBLISHABLE_STATUSES.has(project.status)
        ? L.cannotPublish.stage
        : null;
  const reviewOptions = overview.reviews.map((r) => ({ id: r.id, label: L.version(r.reviewNumber) }));
  const clientLabel = (clientId: string | null) => {
    const share = overview.shares.find((s) => s.clientId === clientId);
    return share?.name ?? share?.email ?? L.client;
  };
  const openRequests = overview.changeRequests.filter((r) => (OPEN_CHANGE_REQUEST_STATUSES as readonly string[]).includes(r.status)).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/projects/${project.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden /> {project.name}
        </Link>
        <ProjectStatusBadge status={shownStatus(project.status, false, asks ? 1 : undefined)} />
      </div>

      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">{L.title}</h2>
        <p className="text-sm text-muted-foreground">
          {L.intro}
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        {awaiting && !asks && <Badge>{L.awaiting(awaiting.reviewNumber)}</Badge>}
        {state?.approval_current && <Badge variant="secondary">{L.approvedCurrent}</Badge>}
        {latest?.status === "approved" && state?.design_changed && <Badge variant="destructive">{L.changedAfterApproval}</Badge>}
        {openRequests > 0 && <Badge variant="outline">{L.openRequests(openRequests)}</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{L.versions}</CardTitle>
              <CardDescription>{L.versionsHint}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {state && latest && (
                <Alert variant={state.design_changed ? "destructive" : "default"}>
                  {state.design_changed ? <AlertTriangle aria-hidden /> : <CheckCircle2 aria-hidden />}
                  <AlertDescription>
                    {state.design_changed
                      ? L.designChanged(latest.reviewNumber)
                      : L.designMatches(latest.reviewNumber)}
                  </AlertDescription>
                </Alert>
              )}
              <PublishReviewForm projectId={project.id} quotations={overview.shareableQuotations} canPublish={canPublish} disabledReason={disabledReason} filmStatus={filmStatus} />
              {awaiting && permissions.canEdit && (
                <div className="space-y-2 border-t pt-4">
                  <h3 className="text-sm font-medium">{L.record.title(awaiting.reviewNumber)}</h3>
                  <RecordDecisionForm projectId={project.id} reviewId={awaiting.id} hasOffer={Boolean(awaiting.quotationId)} clients={overview.shares.map((s) => ({ id: s.clientId, label: s.name ?? s.email ?? L.client }))} />
                </div>
              )}
              {overview.reviews.length > 0 && (
                <ul className="divide-y rounded-lg border">
                  {overview.reviews.map((r) => {
                    const decisions = overview.approvals.filter((a) => a.design_review_id === r.id);
                    const quotation = overview.shareableQuotations.find((q) => q.id === r.quotationId);
                    return (
                      <li key={r.id} className="space-y-1 p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{L.version(r.reviewNumber)}</span>
                          <Badge variant={r.status === "approved" ? "default" : "secondary"}>{reviewStatusLabel(r.status)}</Badge>
                          {r.projectVersion && <span className="text-xs text-muted-foreground">{L.projectVersion(r.projectVersion)}</span>}
                          {r.quotationId && <span className="text-xs text-muted-foreground">{L.withQuotation(quotation?.label ?? null)}</span>}
                        </div>
                        <p className="text-xs text-muted-foreground">{L.sentOn(formatDateTime(r.publishedAt))}</p>
                        {r.message && <p className="whitespace-pre-wrap break-words text-muted-foreground">{r.message}</p>}
                        {r.design && r.design.rooms.length > 0 && (
                          <details>
                            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-medium text-primary hover:underline">{SEND_LABELS.clientView}</summary>
                            <div className="space-y-2">
                              {r.design.rooms.map((room) => (
                                <KitchenFrontSvg key={room.doc.id} room={room.doc} layout={room.layout} className="w-full max-w-xl" />
                              ))}
                            </div>
                          </details>
                        )}
                        {decisions.map((a) => {
                          // Not in the generated types until they are regenerated.
                          const { signature, signer_name } = a as typeof a & { signature?: string | null; signer_name?: string | null };
                          return (
                            <div key={a.id}>
                              <p>
                                <span className="font-medium">{decisionLabel(a.decision)}</span> {L.from} {clientLabel(a.client_id)}
                                {a.recorded_by && a.recorded_by !== a.client_id ? L.recordedByStaff : ""} · {formatDateTime(a.created_at)}
                                {a.comment && <span className="block text-muted-foreground">{a.comment}</span>}
                              </p>
                              {signature && (
                                <figure className="mt-1 w-fit">
                                  <svg viewBox={`0 0 ${SIGNATURE_BOX.width} ${SIGNATURE_BOX.height}`} aria-hidden className="h-16 w-50 rounded-md border bg-card">
                                    <path d={signature} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                                  </svg>
                                  <figcaption className="text-xs text-muted-foreground">{L.record.signedBy(signer_name ?? clientLabel(a.client_id))}</figcaption>
                                </figure>
                              )}
                            </div>
                          );
                        })}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card id="change-requests" className="scroll-mt-20">
            <CardHeader>
              <CardTitle>{L.requests.title}</CardTitle>
              <CardDescription>{L.requests.hint}</CardDescription>
            </CardHeader>
            <CardContent>
              <StaffChangeRequests requests={overview.changeRequests} projectId={project.id} reviews={reviewOptions} canEdit={permissions.canEdit} designHref={isKitchenProject(project.project_type, undefined) ? kitchenPath(project.id) : `/projects/${project.id}/rooms`} />
            </CardContent>
          </Card>

          {permissions.isAdmin && overview.quotationResponses.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{L.quotationResponses}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {overview.quotationResponses.map((r) => (
                    <li key={r.id}>
                      <Link href={`/quotations/${r.quotation_id}`} className="font-medium hover:underline">
                        {r.quotationLabel}
                      </Link>
                      : {QUOTATION_RESPONSE_LABELS[r.response as QuotationResponse] ?? r.response} {L.from} {clientLabel(r.client_id)} · {formatDateTime(r.created_at)}
                      {r.comment && <span className="block text-muted-foreground">{r.comment}</span>}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {!archived && (
            <Card id="dergo" className="scroll-mt-20">
              <CardHeader>
                <CardTitle>{SEND_LABELS.title}</CardTitle>
              </CardHeader>
              <CardContent>{send ? <SendCard {...send} /> : <p className="text-sm text-muted-foreground">{SEND_LABELS.adminOnly}</p>}</CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>{L.access.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <SharingPanel projectId={project.id} shares={overview.shares} invitations={overview.invitations} isAdmin={permissions.isAdmin} />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <details>
                <summary className="cursor-pointer text-base font-semibold">{L.timeline}</summary>
                <div className="mt-3">
                  <ProjectTimeline events={timeline.data ?? []} />
                </div>
              </details>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
