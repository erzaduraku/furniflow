import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle, Plus, Search } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { designButton } from "@/components/layout/design";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectOverviewTable } from "@/features/projects/components/project-overview-table";
import { ProjectTabs, projectTabHref } from "@/features/projects/components/project-tabs";
import { PROJECT_LIST_LABELS } from "@/features/projects/labels";
import { countProjectSummary, listProjectOverviews, PROJECT_TABS, type ProjectTab } from "@/features/projects/queries/overview-queries";
import { localDayKey, zonedLocalToIso } from "@/lib/format/date-sq";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: PROJECT_LIST_LABELS.title };

type ListParams = { tab: ProjectTab; q: string; page: number };

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseParams(raw: Record<string, string | string[] | undefined>, isAdmin: boolean): ListParams {
  const tabValue = first(raw.tab);
  let tab: ProjectTab = (PROJECT_TABS as readonly string[]).includes(tabValue) ? (tabValue as ProjectTab) : "active";
  // Archived projects are admin-only (RLS hides them from employees anyway).
  if (tab === "archived" && !isAdmin) tab = "active";
  const pageValue = first(raw.page);
  const page = /^\d{1,5}$/.test(pageValue) ? Math.max(1, Number(pageValue)) : 1;
  return { tab, q: first(raw.q).slice(0, 100), page };
}

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const user = await requireUser(STAFF_ROLES);
  const isAdmin = user.roles.includes("admin");
  const params = parseParams(await searchParams, isAdmin);
  const tabs = PROJECT_TABS.filter((tab) => tab !== "archived" || isAdmin);

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">{PROJECT_LIST_LABELS.title}</h1>
          <p className="text-[15px] text-muted-foreground">
            <Suspense fallback={isAdmin ? PROJECT_LIST_LABELS.subtitleAdmin : PROJECT_LIST_LABELS.subtitleEmployee}>
              <ProjectSummary />
            </Suspense>
          </p>
        </div>
        {isAdmin && (
          <Link href="/projects/new" className={designButton()}>
            <Plus aria-hidden />
            {PROJECT_LIST_LABELS.newProject}
          </Link>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ProjectTabs current={params.tab} q={params.q} tabs={tabs} />
        <form action="/projects" className="flex w-full gap-2 sm:w-auto">
          {params.tab !== "active" && <input type="hidden" name="tab" value={params.tab} />}
          <label htmlFor="project-search" className="sr-only">{PROJECT_LIST_LABELS.search}</label>
          <input
            id="project-search"
            name="q"
            type="search"
            defaultValue={params.q}
            placeholder={PROJECT_LIST_LABELS.search}
            className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:w-64"
          />
          <button type="submit" aria-label={PROJECT_LIST_LABELS.searchButton} className={cn(buttonVariants({ variant: "outline" }), "size-11 rounded-xl bg-card")}>
            <Search aria-hidden />
          </button>
        </form>
      </div>

      <Suspense key={projectTabHref(params.tab, params.q, params.page)} fallback={<Skeleton className="h-96 w-full rounded-[14px]" />}>
        <ProjectResults params={params} />
      </Suspense>
    </>
  );
}

async function ProjectResults({ params }: { params: ListParams }) {
  const result = await listProjectOverviews(await createClient(), params);

  if (result.outOfRange) {
    return (
      <Alert>
        <AlertCircle aria-hidden />
        <AlertDescription>
          {PROJECT_LIST_LABELS.outOfRange}{" "}
          <Link href={projectTabHref(params.tab, params.q)} className="underline">
            {PROJECT_LIST_LABELS.firstPage}
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <ProjectOverviewTable projects={result.projects} filtered={Boolean(params.q)} />
      {result.pageCount > 1 && (
        <nav className="flex items-center justify-between gap-2 text-sm" aria-label={PROJECT_LIST_LABELS.page(params.page, result.pageCount)}>
          {params.page > 1 ? (
            <Link href={projectTabHref(params.tab, params.q, params.page - 1)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl bg-card")}>
              {PROJECT_LIST_LABELS.previous}
            </Link>
          ) : <span />}
          <span className="text-muted-foreground">{PROJECT_LIST_LABELS.page(params.page, result.pageCount)}</span>
          {params.page < result.pageCount ? (
            <Link href={projectTabHref(params.tab, params.q, params.page + 1)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl bg-card")}>
              {PROJECT_LIST_LABELS.next}
            </Link>
          ) : <span />}
        </nav>
      )}
    </div>
  );
}

async function ProjectSummary() {
  // Read request data (cookies) before the clock, as cacheComponents requires.
  const supabase = await createClient();
  const monthStart = zonedLocalToIso(`${localDayKey(new Date()).slice(0, 7)}-01`, "00:00");
  const { active, finishedThisMonth } = await countProjectSummary(supabase, new Date(monthStart ?? Date.now()));
  return PROJECT_LIST_LABELS.summary(active, finishedThisMonth);
}
