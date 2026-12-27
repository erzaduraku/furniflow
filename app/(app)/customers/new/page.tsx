import type { Metadata } from "next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Klient i ri" };

export default async function NewCustomerPage() {
  await requireUser(["admin"]);

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Klient i ri</CardTitle>
        <CardDescription>Emri dhe mbiemri janë të detyrueshëm; të tjerat janë opsionale.</CardDescription>
      </CardHeader>
      <CardContent>
        <CustomerForm />
      </CardContent>
    </Card>
  );
}
