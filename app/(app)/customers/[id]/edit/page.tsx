import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { fullName } from "@/features/customers/format";
import { getCustomer } from "@/features/customers/queries/customer-queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ndrysho klientin" };

export default async function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  await requireUser(["admin"]);
  const { id } = await params;
  const customer = await getCustomer(await createClient(), id);
  if (!customer) notFound();

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Ndrysho: {fullName(customer)}</CardTitle>
      </CardHeader>
      <CardContent>
        <CustomerForm customerId={customer.id} defaultValues={customer} />
      </CardContent>
    </Card>
  );
}
