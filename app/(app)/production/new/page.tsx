import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ensureManufacturing } from "@/features/manufacturing/queries/ensure";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { StatusBadge } from "@/features/manufacturing/components/reports";
import { CreateOrderForm } from "@/features/production/components/create-order-form";
import { OrderBlockAlert } from "@/features/production/components/order-block-alert";
import { ProjectPicker } from "@/features/production/components/project-picker";
import { loadOrderBlock } from "@/features/production/queries/preproduction-queries";
import { listProjectAssignees } from "@/features/production/queries/production-queries";
import { formatDateTime } from "@/features/projects/format";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { listAcceptedQuotations } from "@/features/quotations/queries/quotation-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money/decimal";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: "Porosi e re prodhimi" };

export default async function NewProductionOrderPage({ searchParams }: PageProps<"/production/new">) {
  const user = await requireUser(STAFF_ROLES);
  const raw = (await searchParams).project;
  const projectId = typeof raw === "string" && uuidSchema.safeParse(raw).success ? raw : "";
  const supabase = await createClient();

  // Approved projects visible to the user (RLS).
  const { data: projects } = await supabase
    .from("projects")
    .select("id, code, name")
    .is("deleted_at", null)
    .in("status", ["approved", "in_production"])
    .order("updated_at", { ascending: false })
    .limit(300);

  const project = projectId ? await getProject(supabase, projectId) : null;
  let body: React.ReactNode = null;
  if (project) {
    // Calculated first, so an outdated result never hides the button; a blocked one still does.
    await ensureManufacturing(supabase, project);
    const [permissions, freshness, assignees, quotations, block] = await Promise.all([
      getProjectPermissions(supabase, user, project.id),
      getSnapshotFreshness(supabase, project),
      listProjectAssignees(supabase, project.id),
      listAcceptedQuotations(supabase, project.id),
      loadOrderBlock(supabase, project.id),
    ]);
    const problems = [
      !permissions.isAdmin && !permissions.canEdit ? "Prodhimin mund ta nisin vetëm administratorët, drejtuesi ose projektuesit e projektit." : null,
      project.status !== "approved" && project.status !== "in_production" ? "Projekti duhet të miratohet më parë." : null,
      freshness.usable ? null : freshness.reason,
    ].filter((p): p is string => !!p);

    body = (
      <div className="space-y-4">
        {freshness.snapshot && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Të dhënat e prodhimit të datës {formatDateTime(freshness.snapshot.createdAt)}
            {freshness.snapshot.projectVersion !== null && ` · versioni i projektit ${freshness.snapshot.projectVersion}`}
            <StatusBadge status={freshness.snapshot.status} />
            <Link href={`/projects/${project.id}/manufacturing`} className="underline">
              Hap të dhënat e prodhimit
            </Link>
          </p>
        )}
        <OrderBlockAlert projectId={project.id} block={block} />
        {problems.length > 0 ? (
          <Alert>
            <AlertTriangle aria-hidden />
            <AlertDescription>
              <ul className="list-disc pl-4">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : (
          <CreateOrderForm
            projectId={project.id}
            blocked={block !== null}
            assignees={assignees}
            quotations={quotations.map((q) => ({ id: q.id, label: `${q.quotation_number} v${q.version_number} · ${formatMoney(String(q.total_amount), q.currency)}` }))}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <Link href="/production" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Punëtoria
      </Link>
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Porosi e re prodhimi</CardTitle>
          <CardDescription>
            Porosia lidhet me të dhënat aktuale të prodhimit (materialet, lista e prerjes, hekurishtet). Ndryshimet e mëvonshme të
            dizajnit nuk i zëvendësojnë; porosia vetëm të paralajmëron.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ProjectPicker projects={(projects ?? []).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))} value={project?.id ?? ""} />
          {projectId && !project && <p className="text-sm text-destructive">Projekti nuk u gjet.</p>}
          {body}
        </CardContent>
      </Card>
    </>
  );
}
