import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle, Plus, Settings2 } from "lucide-react";

import { ListPagination } from "@/components/layout/list-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isAutoPricing } from "@/features/quotations/auto-pricing";
import { QuotationFilters } from "@/features/quotations/components/quotation-filters";
import { QuotationTable } from "@/features/quotations/components/quotation-list";
import { listQuotations } from "@/features/quotations/queries/quotation-queries";
import { parseQuotationSearch, QUOTATION_PAGE_SIZE, quotationListHref, type QuotationSearchParams } from "@/features/quotations/schemas";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Quotations" };

export default async function QuotationsPage({ searchParams }: PageProps<"/quotations">) {
  await requireUser(["admin"]);
  const params = parseQuotationSearch(await searchParams);
  const auto = await isAutoPricing(await createClient());

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">Quotations</h2>
          <p className="text-sm text-muted-foreground">Offers for customers.</p>
        </div>
        <div className="flex gap-2">
          {auto && (
            <Link href="/admin?tab=materials" className={buttonVariants({ variant: "outline" })}>
              <Settings2 aria-hidden />
              Materialet & çmimet
            </Link>
          )}
          <Link href={params.project ? `/quotations/new?project=${params.project}` : "/quotations/new"} className={buttonVariants()}>
            <Plus aria-hidden />
            New quotation
          </Link>
        </div>
      </section>

      <QuotationFilters params={params} />

      <Suspense key={quotationListHref(params)} fallback={<Skeleton className="h-64 w-full" />}>
        <QuotationResults params={params} />
      </Suspense>
    </>
  );
}

async function QuotationResults({ params }: { params: QuotationSearchParams }) {
  const result = await listQuotations(await createClient(), params);
  if (result.outOfRange) {
    return (
      <Alert>
        <AlertCircle aria-hidden />
        <AlertDescription>
          This page does not exist.{" "}
          <Link href={quotationListHref({ ...params, page: 1 })} className="underline">
            Go to the first page
          </Link>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <div className="space-y-4">
      <QuotationTable rows={result.rows} filtered={Boolean(params.q || params.status || params.project || params.view !== "latest")} />
      <ListPagination page={params.page} pageSize={QUOTATION_PAGE_SIZE} total={result.total} pageCount={result.pageCount} hrefFor={(page) => quotationListHref({ ...params, page })} />
    </div>
  );
}
