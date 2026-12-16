import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, Pencil } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArchiveProjectButton } from "@/features/projects/components/archive-project-button";
import { ProjectHistory } from "@/features/projects/components/project-history";
import { ProjectModules } from "@/features/projects/components/project-modules";
import { ProjectStatusBadge } from "@/features/projects/components/project-status-badge";
import { ProjectStatusControl } from "@/features/projects/components/project-status-control";
import { ProjectVersions } from "@/features/projects/components/project-versions";
import { formatDate, formatPrice, personName } from "@/features/projects/format";
import {
  getActualPrice,
  getProject,
  getProjectPermissions,
  listProjectHistory,
  listProjectVersions,
} from "@/features/projects/queries/project-queries";
import { typeLabel } from "@/features/projects/status";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Project" };

const SAVED_MESSAGES: Record<string, string> = {
  created: "Project created.",
  updated: "Changes saved. A new version was recorded if project details changed.",
  restored: "Project restored.",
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
  const { isAdmin } = permissions;
  const archived = Boolean(project.deleted_at);
  const [versions, actualPrice, history] = await Promise.all([
    listProjectVersions(supabase, project.id),
    isAdmin ? getActualPrice(supabase, project.id) : null,
    isAdmin ? listProjectHistory(supabase, project.id) : [],
  ]);
  const savedMessage = typeof saved === "string" ? SAVED_MESSAGES[saved] : undefined;

  return (
    <>
      <Link href="/projects" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Projects
      </Link>

      {savedMessage && (
        <Alert role="status">
          <CheckCircle2 aria-hidden />
          <AlertDescription>{savedMessage}</AlertDescription>
        </Alert>
      )}
      {project.deleted_at && (
        <Alert>
          <AlertTriangle aria-hidden />
          <AlertDescription>
            This project is archived on {formatDate(project.deleted_at)}. It is hidden from employees and clients.
          </AlertDescription>
        </Alert>
      )}

      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight">{project.name}</h2>
            <ProjectStatusBadge status={project.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {project.code} · {typeLabel(project.project_type)} ·{" "}
            <Link href={`/customers/${project.customer.id}`} className="hover:underline">
              {project.customer.name}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canEdit && !archived && (
            <>
              <ProjectStatusControl projectId={project.id} status={project.status} updatedAt={project.updated_at} />
              <Link href={`/projects/${project.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                <Pencil aria-hidden />
                Edit
              </Link>
            </>
          )}
          {isAdmin && <ArchiveProjectButton projectId={project.id} name={project.name} archived={archived} />}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Project information</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Project type" value={typeLabel(project.project_type)} />
              <Detail label="Status" value={<ProjectStatusBadge status={project.status} />} />
              <Detail label="Assigned to" value={personName(project.assignee)} />
              <Detail label="Created by" value={project.creator ? personName(project.creator) : null} />
              <Detail label="Estimated price" value={formatPrice(project.internals?.estimated_price)} />
              {isAdmin && <Detail label="Actual price (admins only)" value={formatPrice(actualPrice)} />}
              <Detail label="Created" value={formatDate(project.created_at)} />
              <Detail label="Last updated" value={formatDate(project.updated_at)} />
              <div className="sm:col-span-2">
                <Detail
                  label="Description"
                  value={project.description && <span className="whitespace-pre-wrap">{project.description}</span>}
                />
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail
                label="Name"
                value={
                  <Link href={`/customers/${project.customer.id}`} className="hover:underline">
                    {project.customer.name}
                  </Link>
                }
              />
              <Detail label="City" value={project.customer.city} />
              <Detail label="Email" value={project.customer.email} />
              <Detail label="Phone" value={project.customer.phone} />
              {project.customer.deleted_at && <Detail label="Customer status" value="Archived" />}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Internal notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap text-muted-foreground">
              {project.internals?.internal_notes || "No internal notes."}
            </p>
          </CardContent>
        </Card>
      </div>

      <ProjectModules projectId={project.id} isAdmin={isAdmin} />

      <div className="grid gap-6 lg:grid-cols-2">
        <ProjectVersions projectId={project.id} versions={versions} />
        {isAdmin && <ProjectHistory entries={history} />}
      </div>
    </>
  );
}
