import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectTimeline } from "@/features/portal/components/project-timeline";
import { PublishReviewForm, RecordDecisionForm } from "@/features/portal/components/staff/review-panel";
import { SharingPanel } from "@/features/portal/components/staff/sharing-panel";
import { StaffChangeRequests } from "@/features/portal/components/staff/staff-change-requests";
import { getClientPortalOverview } from "@/features/portal/queries/client-management-queries";
import { decisionLabel, OPEN_CHANGE_REQUEST_STATUSES, reviewStatusLabel } from "@/features/portal/status";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { formatDateTime } from "@/features/projects/format";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { getWalkinStatus } from "@/features/walkin/queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Client portal" };

const PUBLISHABLE = new Set(["draft", "designing", "waiting_for_client_approval", "approved"]);

export default async function ProjectClientPage({ params }: PageProps<"/projects/[id]/client">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const permissions = await getProjectPermissions(supabase, user, project.id);
  const [overview, timeline, filmStatus] = await Promise.all([
    getClientPortalOverview(supabase, project.id, permissions.isAdmin),
    supabase.rpc("project_timeline", { p_project_id: project.id }),
    permissions.canEdit && !project.deleted_at ? getWalkinStatus(supabase, project.id) : null,
  ]);
  const state = overview.designState;
  const latest = overview.reviews[0];
  const awaiting = latest?.status === "awaiting_approval" ? latest : null;
  const archived = Boolean(project.deleted_at);
  const canPublish = permissions.canEdit && !archived && PUBLISHABLE.has(project.status);
  const disabledReason = !permissions.canEdit
    ? "Only project leads, designers and admins can publish."
    : archived
      ? "Archived projects cannot be published."
      : !PUBLISHABLE.has(project.status)
        ? "The project is past the design stage."
        : null;
  const reviewOptions = overview.reviews.map((r) => ({ id: r.id, label: `Version ${r.reviewNumber}` }));
  const clientLabel = (clientId: string | null) => {
    const share = overview.shares.find((s) => s.clientId === clientId);
    return share?.name ?? share?.email ?? "Client";
  };
  const openRequests = overview.changeRequests.filter((r) => (OPEN_CHANGE_REQUEST_STATUSES as readonly string[]).includes(r.status)).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/projects/${project.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden /> {project.name}
        </Link>
        <ProjectStatusBadge status={project.status} />
      </div>

      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Client portal</h2>
        <p className="text-sm text-muted-foreground">
          Share the project, publish design versions for approval and answer client feedback. Clients only ever see published versions.
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        {awaiting && <Badge>Awaiting client approval (version {awaiting.reviewNumber})</Badge>}
        {state?.approval_current && <Badge variant="secondary">Design approved and current</Badge>}
        {latest?.status === "approved" && state?.design_changed && <Badge variant="destructive">Design changed after approval: new approval required</Badge>}
        {openRequests > 0 && <Badge variant="outline">{openRequests} unresolved change request{openRequests === 1 ? "" : "s"}</Badge>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Design versions</CardTitle>
              <CardDescription>Publishing records an immutable copy of the current rooms and furniture as a new project version.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {state && latest && (
                <Alert variant={state.design_changed ? "destructive" : "default"}>
                  {state.design_changed ? <AlertTriangle aria-hidden /> : <CheckCircle2 aria-hidden />}
                  <AlertDescription>
                    {state.design_changed
                      ? `The design has changed since version ${latest.reviewNumber} was published. Publish a new version so the client reviews what will be built.`
                      : `The current design matches version ${latest.reviewNumber}.`}
                  </AlertDescription>
                </Alert>
              )}
              <PublishReviewForm projectId={project.id} quotations={overview.shareableQuotations} canPublish={canPublish} disabledReason={disabledReason} filmStatus={filmStatus} />
              {awaiting && permissions.canEdit && (
                <div className="space-y-2 border-t pt-4">
                  <h3 className="text-sm font-medium">Record a decision for version {awaiting.reviewNumber}</h3>
                  <RecordDecisionForm projectId={project.id} reviewId={awaiting.id} clients={overview.shares.map((s) => ({ id: s.clientId, label: s.name ?? s.email ?? "Client" }))} />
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
                          <span className="font-medium">Version {r.reviewNumber}</span>
                          <Badge variant={r.status === "approved" ? "default" : "secondary"}>{reviewStatusLabel(r.status)}</Badge>
                          {r.projectVersion && <span className="text-xs text-muted-foreground">project version {r.projectVersion}</span>}
                          {r.quotationId && <span className="text-xs text-muted-foreground">with quotation {quotation?.label ?? "(linked)"}</span>}
                        </div>
                        <p className="text-xs text-muted-foreground">Published {formatDateTime(r.publishedAt)}</p>
                        {r.message && <p className="whitespace-pre-wrap break-words text-muted-foreground">{r.message}</p>}
                        {decisions.map((a) => (
                          <p key={a.id}>
                            <span className="font-medium">{decisionLabel(a.decision)}</span> by {clientLabel(a.client_id)}
                            {a.recorded_by && a.recorded_by !== a.client_id ? " (recorded by staff)" : ""} · {formatDateTime(a.created_at)}
                            {a.comment && <span className="block text-muted-foreground">{a.comment}</span>}
                          </p>
                        ))}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card id="change-requests" className="scroll-mt-20">
            <CardHeader>
              <CardTitle>Change requests</CardTitle>
              <CardDescription>Requests never change the design automatically. Implement them in the room and furniture editors, then publish a new version.</CardDescription>
            </CardHeader>
            <CardContent>
              <StaffChangeRequests requests={overview.changeRequests} projectId={project.id} reviews={reviewOptions} canEdit={permissions.canEdit} />
            </CardContent>
          </Card>

          {permissions.isAdmin && overview.quotationResponses.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Client responses to quotations</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {overview.quotationResponses.map((r) => (
                    <li key={r.id}>
                      <Link href={`/quotations/${r.quotation_id}`} className="font-medium hover:underline">
                        {r.quotationLabel}
                      </Link>
                      : {r.response} by {clientLabel(r.client_id)} · {formatDateTime(r.created_at)}
                      {r.comment && <span className="block text-muted-foreground">{r.comment}</span>}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Access</CardTitle>
            </CardHeader>
            <CardContent>
              <SharingPanel projectId={project.id} shares={overview.shares} invitations={overview.invitations} isAdmin={permissions.isAdmin} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <ProjectTimeline events={timeline.data ?? []} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
