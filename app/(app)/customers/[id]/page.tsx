import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil, Plus } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArchiveCustomerButton } from "@/features/customers/components/archive-customer-button";
import { CustomerProjects } from "@/features/customers/components/customer-projects";
import { formatDate, fullName } from "@/features/customers/format";
import { getCustomer } from "@/features/customers/queries/customer-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customer" };

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{value || "—"}</dd>
    </div>
  );
}

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const customer = await getCustomer(await createClient(), id);
  if (!customer) notFound();

  const isAdmin = user.roles.includes("admin");
  const name = fullName(customer);

  return (
    <>
      <Link href="/customers" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Customers
      </Link>

      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">{name}</h2>
          <p className="text-sm text-muted-foreground">Customer since {formatDate(customer.created_at)}</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Link href={`/customers/${customer.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <Pencil aria-hidden />
              Edit
            </Link>
            <ArchiveCustomerButton customerId={customer.id} name={name} />
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Personal information</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="First name" value={customer.first_name} />
              <Detail label="Last name" value={customer.last_name} />
              <Detail label="Created" value={formatDate(customer.created_at)} />
              <Detail label="Last updated" value={formatDate(customer.updated_at)} />
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contact information</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Email" value={customer.email} />
              <Detail label="Phone" value={customer.phone} />
              <Detail label="Address" value={customer.address_line1} />
              <Detail label="City" value={customer.city} />
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap text-muted-foreground">
              {customer.internal_notes || "No notes."}
            </p>
          </CardContent>
        </Card>
      </div>

      <CustomerProjects
        projects={customer.projects}
        action={
          isAdmin && (
            <Link
              href={`/projects/new?customer=${customer.id}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Plus aria-hidden />
              New project
            </Link>
          )
        }
      />
    </>
  );
}
