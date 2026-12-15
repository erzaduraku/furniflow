import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle, Plus } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { CustomerFilters } from "@/features/customers/components/customer-filters";
import { CustomerPagination } from "@/features/customers/components/customer-pagination";
import { CustomerTable, CustomerTableSkeleton } from "@/features/customers/components/customer-table";
import { listCustomerCities, listCustomers } from "@/features/customers/queries/customer-queries";
import {
  customerListHref,
  parseCustomerSearch,
  type CustomerSearchParams,
} from "@/features/customers/schemas/customer-search";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const user = await requireUser(STAFF_ROLES);
  const params = parseCustomerSearch(await searchParams);
  const cities = await listCustomerCities(await createClient());

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">Customers</h2>
          <p className="text-sm text-muted-foreground">Search, review and manage workshop customers.</p>
        </div>
        {user.roles.includes("admin") && (
          <Link href="/customers/new" className={buttonVariants()}>
            <Plus aria-hidden />
            New customer
          </Link>
        )}
      </section>

      <CustomerFilters q={params.q} city={params.city} sort={params.sort} cities={cities} />

      <Suspense key={customerListHref(params)} fallback={<CustomerTableSkeleton />}>
        <CustomerResults params={params} />
      </Suspense>
    </>
  );
}

async function CustomerResults({ params }: { params: CustomerSearchParams }) {
  const result = await listCustomers(await createClient(), params);

  if (result.outOfRange) {
    return (
      <Alert>
        <AlertCircle aria-hidden />
        <AlertDescription>
          This page does not exist.{" "}
          <Link href={customerListHref({ ...params, page: 1 })} className="underline">
            Go to the first page
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <CustomerTable customers={result.customers} filtered={Boolean(params.q || params.city)} />
      <CustomerPagination params={params} total={result.total} pageCount={result.pageCount} />
    </div>
  );
}
