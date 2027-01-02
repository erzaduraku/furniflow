import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { loadOrderBlock } from "@/features/production/queries/preproduction-queries";
import { ArchiveProjectButton } from "@/features/projects/components/archive-project-button";
import { DesignCard } from "@/features/projects/components/hub/design-card";
import { AppointmentsList, CustomerCard, DocumentsCard, TimelineCard } from "@/features/projects/components/hub/hub-side";
import { JourneySteps } from "@/features/projects/components/hub/journey-steps";
import { NextStepCard } from "@/features/projects/components/hub/next-step-card";
import { ProjectHistory } from "@/features/projects/components/project-history";
import { ProjectStatusControl } from "@/features/projects/components/project-status-control";
import { ProjectVersions } from "@/features/projects/components/project-versions";
import { formatPrice, personName } from "@/features/projects/format";
import { buildHubSteps } from "@/features/projects/hub";
import { PRODUCTION_STEP } from "@/features/projects/journey";
import { HUB_LABELS as L } from "@/features/projects/labels";
import { SEND_LABELS } from "@/features/portal/labels";
import { lastSent } from "@/features/portal/queries/send-queries";
import { loadProjectHub } from "@/features/projects/queries/hub-queries";
import {
  getActualPrice,
  getProject,
  getProjectPermissions,
  listAssignableStaff,
  listProjectHistory,
  listProjectVersions,
} from "@/features/projects/queries/project-queries";
import { shownStatus, statusLabel, typeLabel } from "@/features/projects/status";
import { newQuotationHref, offerHrefForProject } from "@/features/quotations/offer-href";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatDateSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Projekti" };

const STATUS_CHIP: Record<string, string> = {
  completed: "bg-success-soft text-success",
  installed: "bg-success-soft text-success",
  cancelled: "bg-muted text-muted-foreground",
  draft: "bg-muted text-muted-foreground",
};

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{value || "—"}</dd>
    </div>
  );
}

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const { saved } = await searchParams;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const permissions = await getProjectPermissions(supabase, user, project.id);
  const { isAdmin, canEdit } = permissions;
  const archived = Boolean(project.deleted_at);
  const [hub, versions, actualPrice, history, staff, offerHref, sent] = await Promise.all([
    loadProjectHub(supabase, project.id, project.status, isAdmin),
    listProjectVersions(supabase, project.id),
    isAdmin ? getActualPrice(supabase, project.id) : null,
    isAdmin ? listProjectHistory(supabase, project.id) : [],
    canEdit ? listAssignableStaff(supabase) : [],
    isAdmin ? offerHrefForProject(supabase, project.id) : null,
    lastSent(supabase, project.id),
  ]);
  const orderBlock = canEdit && !archived && hub.journey.current === PRODUCTION_STEP && !hub.order ? await loadOrderBlock(supabase, project.id) : null;
  const steps = buildHubSteps(hub.journey, hub.facts);
  const savedMessage = typeof saved === "string" ? L.saved[saved] : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href="/projects" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            {L.back}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{project.name}</h1>
          <p className="text-[15px] text-muted-foreground">
            {[project.code, project.customer.name, hub.siteAddress].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className={cn("rounded-sm px-3 py-1.5 text-[13px] font-semibold", STATUS_CHIP[shownStatus(project.status, hub.order !== null, hub.journey.current)] ?? "bg-attention-soft text-attention-foreground")}>
          {statusLabel(shownStatus(project.status, hub.order !== null, hub.journey.current))}
        </span>
      </div>

      {savedMessage && (
        <Alert role="status">
          <CheckCircle2 aria-hidden />
          <AlertDescription>{savedMessage}</AlertDescription>
        </Alert>
      )}
      {project.deleted_at && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>{L.archivedOn(formatDateSq(project.deleted_at))}</AlertDescription>
        </Alert>
      )}

      <JourneySteps steps={steps} />

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          {!archived && <NextStepCard projectId={project.id} hub={hub} canEdit={canEdit} isAdmin={isAdmin} staff={staff} orderBlock={orderBlock} />}
          <DesignCard projectId={project.id} hub={hub} />
          {sent && <p className="text-sm font-medium text-muted-foreground">{sent.channel === "copy" ? SEND_LABELS.copiedOn(formatDateSq(sent.at)) : SEND_LABELS.sent(SEND_LABELS.channels[sent.channel], formatDateSq(sent.at))}</p>}

          <details className="group rounded-xl border bg-card">
            <summary className="flex min-h-12 cursor-pointer items-center px-5 font-semibold">{L.more}</summary>
            <div className="space-y-5 border-t p-5">
              <div className="flex flex-wrap items-center gap-2">
                {canEdit && !archived && (
                  <>
                    <ProjectStatusControl projectId={project.id} status={project.status} updatedAt={project.updated_at} />
                    <Link href={`/projects/${project.id}/edit`} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-lg")}>
                      <Pencil aria-hidden />
                      {L.edit}
                    </Link>
                  </>
                )}
                {isAdmin && <ArchiveProjectButton projectId={project.id} name={project.name} archived={archived} />}
              </div>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label={L.type} value={typeLabel(project.project_type)} />
                <Detail label={L.assignedTo} value={personName(project.assignee)} />
                <Detail label={L.estimatedPrice} value={formatPrice(project.internals?.estimated_price)} />
                {isAdmin && <Detail label={L.actualPrice} value={formatPrice(actualPrice)} />}
                <Detail label={L.created} value={formatDateSq(project.created_at)} />
                {project.description && <Detail label={L.description} value={<span className="whitespace-pre-wrap">{project.description}</span>} />}
              </dl>
              <nav aria-label={L.modules} className="flex flex-wrap gap-x-5">
                {[
                  { href: `/projects/${project.id}/rooms`, label: L.moduleLinks.rooms },
                  { href: `/projects/${project.id}/furniture`, label: L.moduleLinks.furniture },
                  { href: `/projects/${project.id}/manufacturing`, label: L.moduleLinks.manufacturing },
                  ...(offerHref && !(archived && offerHref === newQuotationHref(project.id)) ? [{ href: offerHref, label: L.moduleLinks.quotations }] : []),
                  { href: `/production?project=${project.id}&group=all&view=list`, label: L.moduleLinks.production },
                  { href: `/projects/${project.id}/client`, label: L.moduleLinks.client },
                  { href: `/projects/${project.id}/kontrolli`, label: L.moduleLinks.preproduction },
                  { href: `/projects/${project.id}/ndryshimi`, label: L.moduleLinks.change },
                ].map((link) => (
                  <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
                    {link.label}
                  </Link>
                ))}
              </nav>
              <div>
                <h3 className="mb-1 text-sm font-semibold">{L.internalNotes}</h3>
                <p className="text-sm whitespace-pre-wrap text-muted-foreground">{project.internals?.internal_notes || L.noNotes}</p>
              </div>
              <div className="grid gap-5 xl:grid-cols-2">
                <ProjectVersions projectId={project.id} versions={versions} />
                {isAdmin && <ProjectHistory entries={history} />}
              </div>
            </div>
          </details>
        </div>

        <aside className="space-y-4">
          <CustomerCard projectId={project.id} customer={project.customer} />
          <AppointmentsList projectId={project.id} hub={hub} canEdit={canEdit && !archived} />
          <TimelineCard hub={hub} />
          <DocumentsCard projectId={project.id} hub={hub} />
        </aside>
      </div>
    </div>
  );
}
