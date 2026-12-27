import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle, Plus } from "lucide-react";

import { ListPagination } from "@/components/layout/list-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductionFilters } from "@/features/production/components/production-filters";
import { DashboardStatsCards, OverdueTasks, ProductionTable, RecentlyCompleted } from "@/features/production/components/production-lists";
import { getDashboardStats, listBoardOrders, listProductionOrders, todayIso } from "@/features/production/queries/production-queries";
import { parseProductionSearch, PRODUCTION_PAGE_SIZE, productionListHref, type ProductionSearchParams } from "@/features/production/schemas";
import { listAssignableStaff } from "@/features/projects/queries/project-queries";
import { WorkshopBoard } from "@/features/workshop/components/workshop-board";
import { BOARD_LABELS } from "@/features/workshop/labels";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: BOARD_LABELS.title };

export default async function ProductionPage({ searchParams }: PageProps<"/production">) {
  const user = await requireUser(STAFF_ROLES);
  const params = parseProductionSearch(await searchParams);
  const supabase = await createClient();
  if (params.view === "board") return <WorkshopBoard orders={await listBoardOrders(supabase, params, user)} params={params} userId={user.id} />;

  const [stats, staff] = await Promise.all([getDashboardStats(supabase), listAssignableStaff(supabase)]);

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">Porositë e prodhimit</h2>
          <p className="text-sm text-muted-foreground">Porositë, fazat, detyrat dhe montimet e punëtorisë.</p>
        </div>
        <Link href="/production" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {BOARD_LABELS.board}
        </Link>
        <Link href={params.project ? `/production/new?project=${params.project}` : "/production/new"} className={buttonVariants()}>
          <Plus aria-hidden />
          Porosi e re prodhimi
        </Link>
      </section>

      <DashboardStatsCards stats={stats} />
      <ProductionFilters params={params} staff={staff} />

      <Suspense key={productionListHref(params)} fallback={<Skeleton className="h-64 w-full" />}>
        <ProductionResults params={params} />
      </Suspense>

      <div className="grid gap-6 lg:grid-cols-2">
        <OverdueTasks tasks={stats.overdueTasks} />
        <RecentlyCompleted orders={stats.recentlyCompleted} />
      </div>
    </>
  );
}

async function ProductionResults({ params }: { params: ProductionSearchParams }) {
  const supabase = await createClient();
  const result = await listProductionOrders(supabase, params);
  if (result.outOfRange) {
    return (
      <Alert>
        <AlertCircle aria-hidden />
        <AlertDescription>
          Kjo faqe nuk ekziston.{" "}
          <Link href={productionListHref({ ...params, page: 1 })} className="underline">
            Shko te faqja e parë
          </Link>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <div className="space-y-4">
      <ProductionTable rows={result.rows} today={todayIso()} />
      <ListPagination page={params.page} pageSize={PRODUCTION_PAGE_SIZE} total={result.total} pageCount={result.pageCount} hrefFor={(page) => productionListHref({ ...params, page })} />
    </div>
  );
}
