import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, FileDown, Printer } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CSV_DOCUMENTS } from "@/engines/manufacturing";
import { BomReport, CuttingListReport, HardwareReport, StatusBadge } from "@/features/manufacturing/components/reports";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { InstallationForm } from "@/features/production/components/installation-form";
import { OrderDetailsForm, StageControl } from "@/features/production/components/order-controls";
import { PriorityBadge, ProductionProgress, ProductionStatusBadge } from "@/features/production/components/production-badges";
import { ProductionHistory } from "@/features/production/components/production-history";
import { TaskPanel } from "@/features/production/components/task-panel";
import { getLatestProjectVersion, getProductionOrder, listProjectAssignees, todayIso } from "@/features/production/queries/production-queries";
import { INSTALLATION_STATUS_LABELS, isFinished } from "@/features/production/status";
import { formatDate, formatDateTime, personName } from "@/features/projects/format";
import { HUB_LABELS } from "@/features/projects/labels";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Production order" };

export default async function ProductionOrderPage({ params, searchParams }: PageProps<"/production/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const installationFailed = (await searchParams).installation === "failed";
  const supabase = await createClient();
  const order = await getProductionOrder(supabase, id);
  if (!order?.project) notFound();
  const project = order.project;

  const [permissions, assignees, latestVersion, fullProject] = await Promise.all([
    getProjectPermissions(supabase, user, project.id),
    listProjectAssignees(supabase, project.id),
    getLatestProjectVersion(supabase, project.id),
    getProject(supabase, project.id),
  ]);
  // The order's own snapshot (documents) and whether it still matches the current design.
  const freshness = fullProject ? await getSnapshotFreshness(supabase, fullProject, order.manufacturing_snapshot_id) : null;
  const snapshot = freshness?.snapshot ?? null;
  const designChanged = (latestVersion !== null && order.source_project_version !== null && latestVersion > order.source_project_version) || (freshness !== null && !freshness.matchesCurrentData);

  const canManage = permissions.isAdmin || permissions.canEdit;
  const canMoveStage = canManage || order.assigned_to === user.id;
  const finished = isFinished(order.status);
  const today = todayIso();
  const names = new Map<string, string>(assignees.map((a) => [a.id, a.name]));
  for (const t of order.tasks) if (t.assignee) names.set(t.assignee.id, personName(t.assignee));
  const snapshotQuery = `?snapshot=${order.manufacturing_snapshot_id}`;

  return (
    <>
      <Link href="/production" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Production
      </Link>

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            {order.order_number} <ProductionStatusBadge status={order.status} /> <PriorityBadge priority={order.priority} />
          </h2>
          <p className="text-sm text-muted-foreground">
            <Link href={`/projects/${project.id}`} className="hover:underline">
              {project.code} {project.name}
            </Link>{" "}
            · {project.customer?.name} · created {formatDate(order.created_at)} by {personName(order.creator)}
          </p>
          <ProductionProgress status={order.status} />
        </div>
        {canMoveStage && <StageControl orderId={order.id} status={order.status} updatedAt={order.updated_at} />}
      </section>

      {installationFailed && (
        <Alert role="status">
          <AlertTriangle aria-hidden />
          <AlertDescription>{HUB_LABELS.next.production.installationNotScheduled}</AlertDescription>
        </Alert>
      )}

      {designChanged && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            The project design changed after this order was created
            {order.source_project_version !== null && ` (order: version ${order.source_project_version}${latestVersion !== null ? `, latest: version ${latestVersion}` : ""})`}. This order may no longer match
            the latest project version; its manufacturing data was not replaced. Create a new production order if the changes must be produced.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Order details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <Detail label="Responsible" value={personName(order.assignee)} />
              <Detail label="Customer" value={[project.customer?.name, project.customer?.phone, project.customer?.email].filter(Boolean).join(" · ") || "—"} />
              <Detail label="Planned" value={`${order.planned_start_date ? formatDate(order.planned_start_date) : "—"} → ${order.planned_completion_date ? formatDate(order.planned_completion_date) : "—"}`} />
              <Detail label="Actual" value={`${order.actual_start_date ? formatDate(order.actual_start_date) : "—"} → ${order.actual_completion_date ? formatDate(order.actual_completion_date) : "—"}`} />
              <Detail label="Source project version" value={order.source_project_version === null ? "—" : `Version ${order.source_project_version}`} />
              <Detail label="Last stage change" value={order.status_changed_at ? formatDateTime(order.status_changed_at) : "—"} />
              {order.quotation_id && permissions.isAdmin && (
                <div>
                  <dt className="text-muted-foreground">Quotation</dt>
                  <dd>
                    <Link href={`/quotations/${order.quotation_id}`} className="underline">
                      Open accepted quotation
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
            {order.notes && <p className="whitespace-pre-line">{order.notes}</p>}
            {canManage && (
              <OrderDetailsForm
                orderId={order.id}
                updatedAt={order.updated_at}
                assignees={assignees}
                initial={{ priority: order.priority, plannedStartDate: order.planned_start_date ?? "", plannedCompletionDate: order.planned_completion_date ?? "", assignedTo: order.assigned_to ?? "", notes: order.notes ?? "" }}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Manufacturing documents</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {snapshot ? (
              <>
                <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  Snapshot of {formatDateTime(snapshot.createdAt)} <StatusBadge status={snapshot.status} />
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/projects/${project.id}/manufacturing${snapshotQuery}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                    Open
                  </Link>
                  <Link href={`/projects/${project.id}/manufacturing/print${snapshotQuery}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                    <Printer aria-hidden /> Print
                  </Link>
                </div>
                <ul className="space-y-1">
                  {CSV_DOCUMENTS.map((doc) => (
                    <li key={doc}>
                      <a href={`/projects/${project.id}/manufacturing/export/${doc}${snapshotQuery}`} className="inline-flex items-center gap-1 hover:underline">
                        <FileDown className="size-3.5" aria-hidden /> {doc} (CSV)
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-muted-foreground">The manufacturing snapshot is not accessible to you.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tasks</CardTitle>
        </CardHeader>
        <CardContent>
          <TaskPanel orderId={order.id} tasks={order.tasks} currentStage={order.status} canManage={canManage} userId={user.id} assignees={assignees} today={today} finished={finished} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Installation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {order.installation && (
              <p className="text-muted-foreground">
                {INSTALLATION_STATUS_LABELS[order.installation.status]} · {formatDateTime(order.installation.planned_start)} – {formatDateTime(order.installation.planned_end)}
                {order.installation.completed_at && ` · completed ${formatDateTime(order.installation.completed_at)}`}
                {order.installation.team.length > 0 && ` · team: ${order.installation.team.map((t) => personName(t.profile)).join(", ")}`}
              </p>
            )}
            {canManage && order.status !== "cancelled" ? (
              <InstallationForm
                orderId={order.id}
                installation={order.installation}
                assignees={assignees}
                defaults={{ address: project.site_address ?? "", contactName: project.customer?.name ?? "", contactPhone: project.customer?.phone ?? "", contactEmail: project.customer?.email ?? "" }}
              />
            ) : (
              !order.installation && <p className="text-muted-foreground">No installation scheduled.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent>
            <ProductionHistory events={order.events} names={names} />
          </CardContent>
        </Card>
      </div>

      {snapshot && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Bill of materials</CardTitle>
            </CardHeader>
            <CardContent>
              <BomReport result={snapshot.result} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cutting list</CardTitle>
            </CardHeader>
            <CardContent>
              <CuttingListReport result={snapshot.result} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Hardware</CardTitle>
            </CardHeader>
            <CardContent>
              <HardwareReport result={snapshot.result} />
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
