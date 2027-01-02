import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProject } from "@/features/projects/queries/project-queries";
import { CreateQuotationForm } from "@/features/quotations/components/create-quotation-form";
import { OpenOffer } from "@/features/quotations/components/open-offer";
import { liveQuotationId } from "@/features/quotations/offer-href";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { LIST_LABELS as L } from "@/features/quotations/labels";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: L.new };

export default async function NewQuotationPage({ searchParams }: PageProps<"/quotations/new">) {
  await requireUser(["admin"]);
  const params = await searchParams;
  const uuid = (raw: string | string[] | undefined) => (typeof raw === "string" && uuidSchema.safeParse(raw).success ? raw : "");
  const supabase = await createClient();

  // Coming from a project there is no form: its offer opens, and is created first when there is none.
  const fromProject = uuid(params.project);
  if (fromProject) {
    const existing = await liveQuotationId(supabase, fromProject);
    if (existing) redirect(`/quotations/${existing}`);
    return (
      <>
        <Link href={`/projects/${fromProject}`} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          {L.backToProject}
        </Link>
        <OpenOffer projectId={fromProject} />
      </>
    );
  }
  const projectId = uuid(params.pick);

  const { data: projects } = await supabase
    .from("projects")
    .select("id, code, name, customer:customers!projects_customer_id_fkey(name)")
    .is("deleted_at", null)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(300);

  const auto = await isAutoPricing(supabase);
  const found = projectId ? await getProject(supabase, projectId) : null;
  const project = found?.deleted_at ? null : found;

  return (
    <>
      <Link href={project ? `/projects/${project.id}` : "/quotations"} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> {project ? project.name : L.title}
      </Link>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>{L.new}</CardTitle>
          <CardDescription>
            {auto
              ? "Çmimet e rreshtave dalin nga të dhënat e tanishme të prodhimit dhe lista e çmimeve të punëtorisë. Të dhënat e vjetruara ose të bllokuara nuk përdoren kurrë."
              : "Çka përfshihet vjen nga të dhënat e tanishme të prodhimit. Çmimin total e shkruan ti."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateQuotationForm
            // Another project starts fresh: its tick depends on its own manufacturing data.
            key={project?.id ?? ""}
            projects={(projects ?? []).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}${p.customer ? ` (${p.customer.name})` : ""}` }))}
            projectId={project ? project.id : ""}
            auto={auto}
          />
        </CardContent>
      </Card>
    </>
  );
}
