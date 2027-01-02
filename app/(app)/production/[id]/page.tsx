import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, FileDown, Printer } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CSV_DOCUMENTS } from "@/engines/manufacturing";
import { BomReport, CuttingListReport, HardwareReport, StatusBadge } from "@/features/manufacturing/components/reports";
import { itemName } from "@/features/manufacturing/engine-text";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { InstallationForm } from "@/features/production/components/installation-form";
import { OrderDetailsForm, StageControl } from "@/features/production/components/order-controls";
import { NextStepButton } from "@/features/production/components/next-step-button";
import { OrderContents, OrderStages, WorkerLinks } from "@/features/production/components/order-overview";
import { PriorityBadge, ProductionStatusBadge } from "@/features/production/components/production-badges";
import { ProductionHistory } from "@/features/production/components/production-history";
import { TaskPanel } from "@/features/production/components/task-panel";
import { DOCUMENT_LABELS, ORDER_LABELS as L } from "@/features/production/labels";
import { canStartProduction } from "@/features/production/preproduction";
import { loadPreproduction } from "@/features/production/queries/preproduction-queries";
import { getLatestProjectVersion, getProductionOrder, listProjectAssignees, todayIso } from "@/features/production/queries/production-queries";
import { INSTALLATION_STATUS_LABELS, isFinished, PRODUCTION_STAGES, type ProductionStage } from "@/features/production/status";
import { formatDate, formatDateTime, personName } from "@/features/projects/format";
import { HUB_LABELS } from "@/features/projects/labels";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { materialText } from "@/features/workshop/labels";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatDateSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: L.pageTitle };

export default async function ProductionOrderPage({ params, searchParams }: PageProps<"/production/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const installationFailed = (await searchParams).installation === "failed";
  const supabase = await createClient();
  const order = await getProductionOrder(supabase, id);
  if (!order?.project) notFound();
  const project = order.project;

  const [permissions, assignees, latestVersion, fullProject, preproduction] = await Promise.all([
    getProjectPermissions(supabase, user, project.id),
    listProjectAssignees(supabase, project.id),
    getLatestProjectVersion(supabase, project.id),
    getProject(supabase, project.id),
    loadPreproduction(supabase, project.id),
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
  const { approval } = preproduction;
  const waitingStart = order.status === "design_approved";
  const changePending = waitingStart && approval.state === "pending";
  // The database enforces the same gate once the migration is applied.
  const startBlocked = waitingStart && preproduction.available && !canStartProduction(preproduction.checks, [{ kind: "deposit", paidDate: preproduction.depositPaidOn }], approval).ok;
  const next = finished ? undefined : (PRODUCTION_STAGES[PRODUCTION_STAGES.indexOf(order.status as ProductionStage) + 1] as ProductionStage | undefined);
  const team = order.installation?.team.map((t) => personName(t.profile)).join(", ");
  const range = (from: string | null, to: string | null) => `${from ? formatDate(from) : "—"} → ${to ? formatDate(to) : "—"}`;

  return (
    <div className="space-y-[22px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href={`/projects/${project.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            ← {project.name}
          </Link>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight sm:text-[28px]">
            {L.title(order.order_number, project.name)} <PriorityBadge priority={order.priority} />
            {finished && <ProductionStatusBadge status={order.status} />}
          </h1>
          <p className="text-[15px] text-muted-foreground">
            {L.responsible(personName(order.assignee))} · {order.installation ? L.installationOn(formatDateSq(order.installation.planned_start.slice(0, 10))) : L.noInstallation}
          </p>
        </div>
        {canMoveStage && next && <NextStepButton orderId={order.id} updatedAt={order.updated_at} next={next} disabled={startBlocked || changePending} />}
      </div>

      {installationFailed && (
        <Alert role="status">
          <AlertTriangle aria-hidden />
          <AlertDescription>{HUB_LABELS.next.production.installationNotScheduled}</AlertDescription>
        </Alert>
      )}

      {changePending ? (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            {L.changePending}{" "}
            <Link href={`/projects/${project.id}/ndryshimi`} className="underline">
              {L.seeChange}
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        designChanged && (
          <Alert>
            <AlertTriangle aria-hidden />
            <AlertDescription>{L.designChanged}</AlertDescription>
          </Alert>
        )
      )}
      {startBlocked && !changePending && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            {L.notReady}{" "}
            <Link href={`/projects/${project.id}/kontrolli`} className="underline">
              {L.openCheck}
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-[22px] lg:flex-row lg:items-start">
        <div className="min-w-0 flex-[1_1_520px] space-y-3">
          <OrderStages status={order.status} />
          {snapshot && <OrderContents result={snapshot.result} />}
        </div>
        <aside className="flex flex-[1_1_300px] flex-col gap-4 lg:max-w-[360px]">
          {snapshot ? <WorkerLinks orderId={order.id} projectId={project.id} snapshotId={order.manufacturing_snapshot_id} /> : <p className="text-sm text-muted-foreground">{L.noSnapshot}</p>}
          <section className="space-y-1.5 rounded-xl border bg-card p-5 text-sm">
            <h2 className="text-base font-semibold">{L.source(approval.approvedNumber)}</h2>
            {snapshot && <p>{[...new Set(snapshot.result.bom.filter((b) => b.kind === "board").map((b) => (b.thicknessMm ? materialText(b.name, b.thicknessMm) : itemName(b.name))))].join(" · ")}</p>}
            <p className="text-muted-foreground">{L.sourceHint}</p>
          </section>
          <section className="rounded-xl border bg-card p-5 text-sm">
            <h2 className="mb-2 text-base font-semibold">{L.dates}</h2>
            <dl className="space-y-2">
              <Detail label={L.planned} value={range(order.planned_start_date, order.planned_completion_date)} />
              <Detail label={L.actual} value={range(order.actual_start_date, order.actual_completion_date)} />
              <Detail label={L.team} value={team || "—"} />
            </dl>
          </section>
        </aside>
      </div>

      <details className="rounded-xl border bg-card">
        <summary className="flex min-h-11 cursor-pointer items-center px-5 text-[15px] font-semibold">{L.more}</summary>
        <div className="space-y-6 p-5 pt-0">
          {canMoveStage && <StageControl orderId={order.id} status={order.status} updatedAt={order.updated_at} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{L.details}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <Detail label={L.responsibleField} value={personName(order.assignee)} />
              <Detail label={L.customer} value={[project.customer?.name, project.customer?.phone, project.customer?.email].filter(Boolean).join(" · ") || "—"} />
              <Detail label={L.planned} value={range(order.planned_start_date, order.planned_completion_date)} />
              <Detail label={L.actual} value={range(order.actual_start_date, order.actual_completion_date)} />
              <Detail label={L.sourceVersion} value={order.source_project_version === null ? "—" : L.version(order.source_project_version)} />
              <Detail label={L.stageChanged} value={order.status_changed_at ? formatDateTime(order.status_changed_at) : "—"} />
              {order.quotation_id && permissions.isAdmin && (
                <div>
                  <dt className="text-muted-foreground">{L.quotation}</dt>
                  <dd>
                    <Link href={`/quotations/${order.quotation_id}`} className="underline">
                      {L.openQuotation}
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
            <CardTitle>{L.documents}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {snapshot ? (
              <>
                <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  {L.snapshotOf(formatDateTime(snapshot.createdAt))} <StatusBadge status={snapshot.status} />
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/projects/${project.id}/manufacturing${snapshotQuery}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                    {L.open}
                  </Link>
                  <Link href={`/projects/${project.id}/manufacturing/print${snapshotQuery}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                    <Printer aria-hidden /> {L.print}
                  </Link>
                </div>
                <ul className="space-y-1">
                  {CSV_DOCUMENTS.map((doc) => (
                    <li key={doc}>
                      <a href={`/projects/${project.id}/manufacturing/export/${doc}${snapshotQuery}`} className="inline-flex items-center gap-1 hover:underline">
                        <FileDown className="size-3.5" aria-hidden /> {DOCUMENT_LABELS[doc]} (CSV)
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-muted-foreground">{L.noSnapshot}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{L.tasks}</CardTitle>
        </CardHeader>
        <CardContent>
          <TaskPanel orderId={order.id} tasks={order.tasks} currentStage={order.status} canManage={canManage} userId={user.id} assignees={assignees} today={today} finished={finished} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{L.installation}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {order.installation && (
              <p className="text-muted-foreground">
                {INSTALLATION_STATUS_LABELS[order.installation.status]} · {formatDateTime(order.installation.planned_start)} – {formatDateTime(order.installation.planned_end)}
                {order.installation.completed_at && ` · ${L.completedOn(formatDateTime(order.installation.completed_at))}`}
                {order.installation.team.length > 0 && ` · ${L.teamList(team ?? "")}`}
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
              !order.installation && <p className="text-muted-foreground">{L.noSchedule}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{L.history}</CardTitle>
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
              <CardTitle>{L.materialList}</CardTitle>
            </CardHeader>
            <CardContent>
              <BomReport result={snapshot.result} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{L.cuttingList}</CardTitle>
            </CardHeader>
            <CardContent>
              <CuttingListReport result={snapshot.result} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{L.hardware}</CardTitle>
            </CardHeader>
            <CardContent>
              <HardwareReport result={snapshot.result} />
            </CardContent>
          </Card>
        </div>
      )}
        </div>
      </details>
    </div>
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
