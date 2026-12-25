import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { getProject } from "@/features/projects/queries/project-queries";
import { CreateQuotationForm } from "@/features/quotations/components/create-quotation-form";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: "New quotation" };

export default async function NewQuotationPage({ searchParams }: PageProps<"/quotations/new">) {
  await requireUser(["admin"]);
  const raw = (await searchParams).project;
  const projectId = typeof raw === "string" && uuidSchema.safeParse(raw).success ? raw : "";
  const supabase = await createClient();

  const { data: projects } = await supabase
    .from("projects")
    .select("id, code, name, customer:customers!projects_customer_id_fkey(name)")
    .is("deleted_at", null)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(300);

  let manufacturingProblem: string | null = null;
  const auto = await isAutoPricing(supabase);
  const project = projectId ? await getProject(supabase, projectId) : null;
  if (project) {
    const freshness = await getSnapshotFreshness(supabase, project);
    manufacturingProblem = freshness.usable ? null : freshness.reason;
  }

  return (
    <>
      <Link href="/quotations" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Quotations
      </Link>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>New quotation</CardTitle>
          <CardDescription>
            {auto
              ? "Items are priced from the project's current manufacturing data and the workshop price list. Outdated or blocked manufacturing data is never used."
              : "What is included comes from the project's current manufacturing data. You type the total price."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateQuotationForm
            projects={(projects ?? []).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}${p.customer ? ` (${p.customer.name})` : ""}` }))}
            projectId={project ? project.id : ""}
            manufacturingProblem={manufacturingProblem}
            auto={auto}
          />
        </CardContent>
      </Card>
    </>
  );
}
