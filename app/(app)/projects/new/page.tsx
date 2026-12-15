import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { fullName } from "@/features/customers/format";
import { getCustomer } from "@/features/customers/queries/customer-queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New project" };

/** Entry point for project creation, prefilled from `?customer=<id>`. The project form ships with project management. */
export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  await requireUser(["admin"]);
  const { customer: customerParam } = await searchParams;
  const customerId = typeof customerParam === "string" ? customerParam : "";
  const customer = await getCustomer(await createClient(), customerId);
  if (!customer) notFound();

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>New project for {fullName(customer)}</CardTitle>
        <CardDescription>
          Project creation is not available yet. It will open here, linked to this customer, once
          project management is implemented.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Link href={`/customers/${customer.id}`} className={buttonVariants({ variant: "outline" })}>
          Back to customer
        </Link>
      </CardFooter>
    </Card>
  );
}
