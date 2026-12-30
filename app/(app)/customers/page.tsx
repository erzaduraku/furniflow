import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense } from "react";
import { Plus, Search } from "lucide-react";

import { designButton } from "@/components/layout/design";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomerProfile } from "@/features/customers/components/customer-profile";
import { CUSTOMER_LABELS as L } from "@/features/customers/labels";
import { hasPortalAccess, listCustomerRows } from "@/features/customers/queries/customer-overview-queries";
import { getCustomer } from "@/features/customers/queries/customer-queries";
import { listCustomerProjectOverviews } from "@/features/projects/queries/overview-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: L.title };

type ListParams = { q: string; page: number; selected: string | null };

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function hrefFor(params: Partial<ListParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  if (params.selected) search.set("selected", params.selected);
  const query = search.toString();
  return query ? `/customers?${query}` : "/customers";
}

/** One read for the list and for the customer that is open by default. */
const loadRows = cache(async (q: string, page: number) => listCustomerRows(await createClient(), { q, page }));

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const user = await requireUser(STAFF_ROLES);
  const raw = await searchParams;
  const pageValue = first(raw.page);
  const selectedValue = first(raw.selected);
  const params: ListParams = {
    q: first(raw.q).trim().slice(0, 100),
    page: /^\d{1,5}$/.test(pageValue) ? Math.max(1, Number(pageValue)) : 1,
    selected: uuidSchema.safeParse(selectedValue).success ? selectedValue : null,
  };
  const isAdmin = user.roles.includes("admin");

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">{L.title}</h1>
          <p className="text-[15px] text-muted-foreground">{L.subtitle}</p>
        </div>
        {isAdmin && (
          <Link href="/customers/new" className={designButton("secondary")}>
            <Plus aria-hidden />
            {L.newCustomer}
          </Link>
        )}
      </section>

      <div className="grid items-start gap-5.5 lg:grid-cols-[320px_1fr]">
        <div className={cn("space-y-3", params.selected && "hidden lg:block")}>
          <form action="/customers" className="flex gap-2">
            <label htmlFor="customer-search" className="sr-only">{L.search}</label>
            <input
              id="customer-search"
              name="q"
              type="search"
              defaultValue={params.q}
              placeholder={L.search}
              className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
            <button type="submit" aria-label={L.searchButton} className={cn(buttonVariants({ variant: "outline" }), "size-11 rounded-lg bg-card")}>
              <Search aria-hidden />
            </button>
          </form>
          <Suspense key={hrefFor({ q: params.q, page: params.page })} fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
            <CustomerList params={params} />
          </Suspense>
        </div>

        <div className={cn(!params.selected && "hidden lg:block")}>
          {params.selected ? (
            <>
              <Link href={hrefFor({ q: params.q, page: params.page })} className="mb-3 inline-flex min-h-11 items-center text-sm font-medium text-primary lg:hidden">
                {L.backToList}
              </Link>
              <Suspense key={params.selected} fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
                <SelectedCustomer id={params.selected} isAdmin={isAdmin} />
              </Suspense>
            </>
          ) : (
            <Suspense key={hrefFor({ q: params.q, page: params.page })} fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
              <FirstCustomer params={params} isAdmin={isAdmin} />
            </Suspense>
          )}
        </div>
      </div>
    </>
  );
}

async function CustomerList({ params }: { params: ListParams }) {
  const result = await loadRows(params.q, params.page);
  if (result.customers.length === 0) {
    return (
      <p className="rounded-xl border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
        {params.q ? L.emptyFiltered : L.empty}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <ul aria-label={L.list} className="space-y-1 rounded-card border bg-card p-2.5">
        {result.customers.map((customer, index) => {
          const selected = customer.id === params.selected;
          // Without a choice the first customer is open beside the list (large screens only).
          const openByDefault = !params.selected && index === 0;
          return (
            <li key={customer.id}>
              <Link
                href={hrefFor({ ...params, selected: customer.id })}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "flex min-h-14 items-center justify-between gap-3 rounded-lg px-3.5 py-2 hover:bg-accent/60",
                  selected && "bg-accent hover:bg-accent",
                  openByDefault && "lg:bg-accent lg:hover:bg-accent",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{customer.name}</span>
                  {customer.city && <span className="block truncate text-[13px] text-muted-foreground">{customer.city}</span>}
                </span>
                <span className="shrink-0 text-[13px] text-muted-foreground">{L.projects(customer.projectCount)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {result.pageCount > 1 && (
        <nav className="flex items-center justify-between gap-2 text-sm" aria-label={L.page(params.page, result.pageCount)}>
          {params.page > 1 ? (
            <Link href={hrefFor({ ...params, page: params.page - 1 })} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-lg bg-card")}>{L.previous}</Link>
          ) : <span />}
          <span className="text-muted-foreground">{L.page(params.page, result.pageCount)}</span>
          {params.page < result.pageCount ? (
            <Link href={hrefFor({ ...params, page: params.page + 1 })} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-lg bg-card")}>{L.next}</Link>
          ) : <span />}
        </nav>
      )}
    </div>
  );
}

async function FirstCustomer({ params, isAdmin }: { params: ListParams; isAdmin: boolean }) {
  const first = (await loadRows(params.q, params.page)).customers[0];
  if (first) return <SelectedCustomer id={first.id} isAdmin={isAdmin} />;
  return <div className="rounded-xl border border-dashed bg-card/60 px-6 py-16 text-center text-sm text-muted-foreground">{L.pickOne}</div>;
}

async function SelectedCustomer({ id, isAdmin }: { id: string; isAdmin: boolean }) {
  const supabase = await createClient();
  const customer = await getCustomer(supabase, id);
  if (!customer) return <p className="rounded-xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">{L.notFound}</p>;
  const projects = await listCustomerProjectOverviews(supabase, customer.id);
  const portalAccess = await hasPortalAccess(supabase, projects.map((project) => project.id));
  return <CustomerProfile customer={customer} projects={projects} portalAccess={portalAccess} isAdmin={isAdmin} />;
}
