import type { Metadata } from "next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New customer" };

export default async function NewCustomerPage() {
  await requireUser(["admin"]);

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>New customer</CardTitle>
        <CardDescription>First and last name are required; everything else is optional.</CardDescription>
      </CardHeader>
      <CardContent>
        <CustomerForm />
      </CardContent>
    </Card>
  );
}
