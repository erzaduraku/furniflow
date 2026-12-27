import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, personName } from "@/features/projects/format";
import { getProject, getProjectVersion } from "@/features/projects/queries/project-queries";
import { statusLabel, typeLabel, versionLabelSq } from "@/features/projects/status";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Versioni i projektit" };

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words whitespace-pre-wrap">{value || "—"}</dd>
    </div>
  );
}

function text(snapshot: Record<string, unknown>, key: string): string | null {
  const value = snapshot[key];
  return typeof value === "string" ? value : null;
}

/** Read-only view of a saved version. Nothing here can change the current project. */
export default async function ProjectVersionPage({ params }: PageProps<"/projects/[id]/versions/[version]">) {
  await requireUser(STAFF_ROLES);
  const { id, version: versionParam } = await params;
  const supabase = await createClient();
  const [project, version] = await Promise.all([
    getProject(supabase, id),
    getProjectVersion(supabase, id, Number(versionParam)),
  ]);
  if (!project || !version) notFound();

  const snapshot =
    version.snapshot && typeof version.snapshot === "object" && !Array.isArray(version.snapshot)
      ? (version.snapshot as Record<string, unknown>)
      : {};
  const assignedTo = text(snapshot, "assigned_to");
  const assigneeLabel = !assignedTo
    ? "Pa përgjegjës"
    : assignedTo === project.assignee?.id
      ? personName(project.assignee)
      : "Një punëtor tjetër";

  return (
    <>
      <Link href={`/projects/${project.id}`} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {project.name}
      </Link>

      <Alert>
        <Info aria-hidden />
        <AlertDescription>
          Po shikon një version të ruajtur. Nuk mund të ndryshohet dhe nuk e ndikon projektin aktual.
        </AlertDescription>
      </Alert>

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Versioni {version.version_number}</CardTitle>
          <CardDescription>
            {version.label ? versionLabelSq(version.label) : "—"} · {formatDateTime(version.created_at)} ·{" "}
            {version.author ? personName(version.author) : "Sistemi"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {version.notes && <p className="text-sm">“{version.notes}”</p>}
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field label="Emri i projektit" value={text(snapshot, "name")} />
            <Field label="Kodi" value={text(snapshot, "code")} />
            <Field label="Lloji i projektit" value={typeLabel(text(snapshot, "project_type") ?? "")} />
            <Field label="Statusi" value={statusLabel(text(snapshot, "status") ?? "")} />
            <Field label="Përgjegjës" value={assigneeLabel} />
            <Field label="Klienti" value={text(snapshot, "customer_id") === project.customer.id ? project.customer.name : "Një klient tjetër"} />
            <div className="sm:col-span-2">
              <Field label="Përshkrimi" value={text(snapshot, "description")} />
            </div>
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
