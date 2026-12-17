import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Box, Info } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PREVIEW_CATALOG, findMaterial } from "@/features/furniture/materials/catalog";
import { AppointmentsCard } from "@/features/portal/components/appointments-card";
import { ChangeRequestForm } from "@/features/portal/components/change-request-form";
import { ChangeRequestList } from "@/features/portal/components/change-request-list";
import { DesignDecisionPanel } from "@/features/portal/components/design-decision-panel";
import { ProjectTimeline } from "@/features/portal/components/project-timeline";
import { RoomPlanSvg } from "@/features/portal/components/room-plan-svg";
import { getClientProjectDetails, listPortalAppointments } from "@/features/portal/queries/portal-queries";
import { designMaterialIds } from "@/features/portal/snapshot";
import { decisionLabel, reviewStatusLabel } from "@/features/portal/status";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { formatDate, formatDateTime } from "@/features/projects/format";
import { typeLabel } from "@/features/projects/status";
import { QUOTATION_STATUS_LABELS } from "@/features/quotations/status";
import { CABINET_DEFINITIONS } from "@/engines/cabinet";
import { formatMoney } from "@/lib/money/decimal";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Project" };

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{value || "—"}</dd>
    </div>
  );
}

const cabinetLabel = (type: string) => (type in CABINET_DEFINITIONS ? CABINET_DEFINITIONS[type as keyof typeof CABINET_DEFINITIONS].label : type);

export default async function ClientProjectPage({ params, searchParams }: PageProps<"/portal/projects/[id]">) {
  const user = await requireUser(["client"]);
  const { id } = await params;
  const { version } = await searchParams;
  const reviewNumber = typeof version === "string" && /^\d{1,6}$/.test(version) ? Number(version) : undefined;
  const supabase = await createClient();
  const details = await getClientProjectDetails(supabase, user.id, id, reviewNumber);
  if (!details) notFound();
  const appointments = await listPortalAppointments(supabase, id).catch(() => null);

  const { project, current, reviews, approvals, quotations, changeRequests, timeline } = details;
  const latest = reviews[0];
  const isLatest = current?.review.id === latest?.id;
  const reviewLabels = Object.fromEntries(reviews.map((r) => [r.id, `design version ${r.reviewNumber}`]));
  const linkedQuotation = current?.review.quotationId ? quotations.find((q) => q.id === current.review.quotationId) : undefined;
  const currentApprovals = current ? approvals.filter((a) => a.design_review_id === current.review.id) : [];
  const materials = current?.design ? designMaterialIds(current.design).map((mid) => findMaterial(PREVIEW_CATALOG, mid)?.name ?? mid) : [];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/portal" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden /> My projects
        </Link>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-xl">{project.name}</CardTitle>
              <CardDescription>
                {typeLabel(project.project_type)} · {project.code}
              </CardDescription>
            </div>
            <ProjectStatusBadge status={project.status} />
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label="Last updated" value={formatDate(project.updated_at)} />
            <Detail label="Site address" value={project.site_address} />
            <Detail label="Rooms" value={current?.design ? current.design.rooms.map((r) => r.doc.name).join(", ") : null} />
            <Detail label="Design version" value={current ? `${current.review.reviewNumber} (${reviewStatusLabel(current.review.status)})` : "Not shared yet"} />
          </dl>
          {project.description && <p className="mt-4 text-sm whitespace-pre-wrap break-words">{project.description}</p>}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Design</CardTitle>
              <CardDescription>
                {current
                  ? `Version ${current.review.reviewNumber}, shared ${formatDateTime(current.review.publishedAt)}${current.projectVersion ? ` · project version ${current.projectVersion}` : ""}`
                  : "The workshop has not shared a design with you yet."}
              </CardDescription>
              {reviews.length > 1 && (
                <nav aria-label="Design versions" className="flex flex-wrap gap-1.5 pt-2">
                  {reviews.map((r) => (
                    <Link
                      key={r.id}
                      href={`/portal/projects/${project.id}?version=${r.reviewNumber}`}
                      aria-current={r.id === current?.review.id ? "page" : undefined}
                      className={cn(buttonVariants({ variant: r.id === current?.review.id ? "default" : "outline", size: "xs" }))}
                    >
                      v{r.reviewNumber}
                    </Link>
                  ))}
                </nav>
              )}
            </CardHeader>
            {current && (
              <CardContent className="space-y-6">
                {!isLatest && (
                  <Alert>
                    <Info aria-hidden />
                    <AlertDescription>You are looking at an earlier version. The latest is version {latest.reviewNumber}.</AlertDescription>
                  </Alert>
                )}
                {current.review.message && <p className="rounded-md bg-muted p-3 text-sm whitespace-pre-wrap break-words">{current.review.message}</p>}
                {!current.design ? (
                  <p className="text-sm text-destructive">This design version could not be displayed.</p>
                ) : (
                  current.design.rooms.map((room) => (
                    <section key={room.doc.id} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-medium">
                          {room.doc.name} <span className="text-xs font-normal text-muted-foreground">ceiling {room.doc.ceilingHeightMm} mm</span>
                        </h3>
                        <Link
                          href={`/portal/projects/${project.id}/viewer?room=${room.doc.id}&version=${current.review.reviewNumber}`}
                          className={buttonVariants({ size: "sm" })}
                        >
                          <Box aria-hidden /> Open 3D view
                        </Link>
                      </div>
                      <div className="rounded-lg border bg-muted/20 p-2">
                        <RoomPlanSvg room={room.doc} layout={room.layout} className="mx-auto h-auto max-h-[28rem] w-full" />
                      </div>
                      {room.furniture.length > 0 && (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Furniture</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead className="text-right">W × H × D (mm)</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {room.furniture.map((f) => (
                                <TableRow key={f.id}>
                                  <TableCell className="font-medium">{f.name}</TableCell>
                                  <TableCell>{cabinetLabel(f.cabinetType)}</TableCell>
                                  <TableCell className="text-right tabular-nums">
                                    {f.widthMm} × {f.heightMm} × {f.depthMm}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </section>
                  ))
                )}
                {materials.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium">Selected materials</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {materials.map((m) => (
                        <Badge key={m} variant="outline">
                          {m}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div id="decision" className="scroll-mt-20 space-y-3">
                  {current.review.status === "awaiting_approval" && isLatest ? (
                    <DesignDecisionPanel
                      projectId={project.id}
                      reviewId={current.review.id}
                      reviewNumber={current.review.reviewNumber}
                      quotationLabel={linkedQuotation ? `${linkedQuotation.quotationNumber} v${linkedQuotation.versionNumber}` : null}
                    />
                  ) : (
                    <p className="text-sm">
                      Status of this version: <span className="font-medium">{reviewStatusLabel(current.review.status)}</span>
                    </p>
                  )}
                  {currentApprovals.length > 0 && (
                    <ul className="space-y-1 text-sm">
                      {currentApprovals.map((a) => (
                        <li key={a.id}>
                          <span className="font-medium">{decisionLabel(a.decision)}</span> · {formatDateTime(a.created_at)}
                          {a.comment && <span className="block text-muted-foreground">{a.comment}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quotation</CardTitle>
              <CardDescription>Quotations the workshop has shared with you.</CardDescription>
            </CardHeader>
            <CardContent>
              {quotations.length === 0 ? (
                <p className="text-sm text-muted-foreground">No quotation has been shared yet.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {quotations.map((q) => (
                    <li key={q.id}>
                      <Link href={`/portal/quotations/${q.id}`} className="flex flex-col gap-1 p-3 text-sm hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                        <span className="flex flex-wrap items-center gap-2 font-medium">
                          {q.quotationNumber} v{q.versionNumber}
                          <Badge variant={q.status === "accepted" ? "default" : "secondary"}>{QUOTATION_STATUS_LABELS[q.status]}</Badge>
                          {q.supersededAt && <Badge variant="outline">Replaced</Badge>}
                          {q.id === linkedQuotation?.id && <Badge variant="outline">Linked to this design</Badge>}
                        </span>
                        <span className="text-muted-foreground">
                          {formatMoney(q.total, q.currency)}
                          {q.validUntil ? ` · valid until ${formatDate(q.validUntil)}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card id="change-requests" className="scroll-mt-20">
            <CardHeader>
              <CardTitle>Change requests</CardTitle>
              <CardDescription>Ask for changes to the design. The workshop reviews every request; the design changes only in a new version.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {project.status !== "completed" && project.status !== "cancelled" && <ChangeRequestForm projectId={project.id} designReviewId={current?.review.id ?? null} />}
              <ChangeRequestList requests={changeRequests} projectId={project.id} reviewLabels={reviewLabels} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <AppointmentsCard appointments={appointments} now={new Date()} />
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <ProjectTimeline events={timeline} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
