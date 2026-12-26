import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ClipboardCheck, Footprints, FolderOpen, Receipt } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RoomPlanSvg } from "@/features/portal/components/room-plan-svg";
import { getClientDashboard } from "@/features/portal/queries/portal-queries";
import { reviewStatusLabel } from "@/features/portal/status";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { formatDate, formatDateTime } from "@/features/projects/format";
import { typeLabel } from "@/features/projects/status";
import { QUOTATION_STATUS_LABELS } from "@/features/quotations/status";
import { WALKIN_TEXT } from "@/features/walkin/labels";
import { hasPortalWalkin } from "@/features/walkin/queries";
import { formatMoney } from "@/lib/money/decimal";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My projects" };

export default async function PortalDashboardPage() {
  const user = await requireUser(["client"]);
  const supabase = await createClient();
  const dashboard = await getClientDashboard(supabase);
  const firstName = user.fullName?.split(" ")[0];
  const films = await Promise.all(dashboard.projects.map(async (p) => ((await hasPortalWalkin(supabase, p.id)) ? p : null)));
  const walkins = films.filter((p) => p !== null);

  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Welcome{firstName ? `, ${firstName}` : ""}</h2>
        <p className="text-sm text-muted-foreground">Follow your furniture projects, review designs and quotations, and send us your feedback.</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <FolderOpen className="size-4" aria-hidden /> Active projects
            </CardDescription>
            <CardTitle className="text-3xl tabular-nums">{dashboard.projects.filter((p) => p.status !== "completed" && p.status !== "cancelled").length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <ClipboardCheck className="size-4" aria-hidden /> Designs awaiting your approval
            </CardDescription>
            <CardTitle className="text-3xl tabular-nums">{dashboard.pendingApprovals.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Receipt className="size-4" aria-hidden /> Open quotations
            </CardDescription>
            <CardTitle className="text-3xl tabular-nums">{dashboard.openQuotations.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {(dashboard.pendingApprovals.length > 0 || dashboard.openQuotations.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Waiting for you</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-lg border">
              {dashboard.pendingApprovals.map(({ project, review }) => (
                <li key={review.id}>
                  <Link href={`/portal/projects/${project.id}#decision`} className="flex flex-col gap-0.5 p-3 text-sm hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                    <span className="font-medium">Approve design version {review.reviewNumber} · {project.name}</span>
                    <span className="text-xs text-muted-foreground">Shared {formatDate(review.publishedAt)}</span>
                  </Link>
                </li>
              ))}
              {dashboard.openQuotations.map(({ project, quotation }) => (
                <li key={quotation.id}>
                  <Link href={`/portal/quotations/${quotation.id}`} className="flex flex-col gap-0.5 p-3 text-sm hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                    <span className="font-medium">
                      Review quotation {quotation.quotationNumber} v{quotation.versionNumber} · {project.name}
                    </span>
                    <span className="text-xs text-muted-foreground">{quotation.validUntil ? `Valid until ${formatDate(quotation.validUntil)}` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {walkins.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {walkins.map((p) => (
            <li key={p.id}>
              <Link href={`/portal/projects/${p.id}/ec-brenda`} className="flex min-h-11 items-center gap-3 rounded-xl border bg-card p-4 font-medium hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <Footprints className="size-5 shrink-0" aria-hidden />
                <span className="break-words">
                  {WALKIN_TEXT.portalTitle}
                  <span className="block text-xs font-normal text-muted-foreground">{p.name}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">Your projects</h3>
        {dashboard.projects.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No projects yet</CardTitle>
              <CardDescription>When the workshop shares a project with you, it will appear here.</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {dashboard.projects.map((p) => {
              const room = p.design?.rooms[0];
              return (
                <Link key={p.id} href={`/portal/projects/${p.id}`} className="group rounded-xl border bg-card transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <div className="aspect-[4/3] overflow-hidden rounded-t-xl border-b bg-muted/30 p-2">
                    {room ? (
                      <RoomPlanSvg room={room.doc} layout={room.layout} compact className="h-full w-full" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Design not shared yet</div>
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium break-words">{p.name}</p>
                      <ProjectStatusBadge status={p.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {typeLabel(p.project_type)} · {p.code} · updated {formatDate(p.updated_at)}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.latestReview && <Badge variant="outline">Design v{p.latestReview.reviewNumber}: {reviewStatusLabel(p.latestReview.status)}</Badge>}
                      {p.quotation && (
                        <Badge variant="outline">
                          Quotation {QUOTATION_STATUS_LABELS[p.quotation.status]} · {formatMoney(p.quotation.total, p.quotation.currency)}
                        </Badge>
                      )}
                      {p.openChangeRequests > 0 && <Badge variant="secondary">{p.openChangeRequests} open change request{p.openChangeRequests === 1 ? "" : "s"}</Badge>}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Bell className="size-4" aria-hidden /> Latest updates
          </CardTitle>
          <Link href="/notifications" className="text-sm text-primary hover:underline">
            All notifications
          </Link>
        </CardHeader>
        <CardContent>
          {dashboard.updates.length === 0 ? (
            <p className="text-sm text-muted-foreground">No updates yet.</p>
          ) : (
            <ul className="space-y-2">
              {dashboard.updates.map((n) => (
                <li key={n.id} className="text-sm">
                  {n.link ? (
                    <Link href={n.link} className="font-medium hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{n.title}</span>
                  )}
                  <span className="ml-2 text-xs text-muted-foreground">{formatDateTime(n.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
