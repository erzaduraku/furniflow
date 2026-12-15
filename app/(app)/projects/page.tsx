import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle, Plus } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { ProjectFilters } from "@/features/projects/components/project-filters";
import { ProjectPagination } from "@/features/projects/components/project-pagination";
import { ProjectTable, ProjectTableSkeleton } from "@/features/projects/components/project-table";
import { listAssignableStaff, listProjects } from "@/features/projects/queries/project-queries";
import {
  hasProjectFilters,
  parseProjectSearch,
  projectListHref,
  type ProjectSearchParams,
} from "@/features/projects/schemas/project-search";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const user = await requireUser(STAFF_ROLES);
  const isAdmin = user.roles.includes("admin");
  const params = parseProjectSearch(await searchParams);
  // Archived projects are admin-only (RLS hides them from employees anyway).
  if (!isAdmin) params.view = "active";
  const staff = await listAssignableStaff(await createClient());

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">Projects</h2>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? "All workshop projects." : "Projects you are assigned to."}
          </p>
        </div>
        {isAdmin && (
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus aria-hidden />
            New project
          </Link>
        )}
      </section>

      <ProjectFilters params={params} staff={staff} showViews={isAdmin} />

      <Suspense key={projectListHref(params)} fallback={<ProjectTableSkeleton />}>
        <ProjectResults params={params} />
      </Suspense>
    </>
  );
}

async function ProjectResults({ params }: { params: ProjectSearchParams }) {
  const result = await listProjects(await createClient(), params);

  if (result.outOfRange) {
    return (
      <Alert>
        <AlertCircle aria-hidden />
        <AlertDescription>
          This page does not exist.{" "}
          <Link href={projectListHref({ ...params, page: 1 })} className="underline">
            Go to the first page
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <ProjectTable projects={result.projects} filtered={hasProjectFilters(params)} archived={params.view === "archived"} />
      <ProjectPagination params={params} total={result.total} pageCount={result.pageCount} />
    </div>
  );
}
