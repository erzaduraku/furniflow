import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Administration" };

export default function AdminPage() {
  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Administration</h2>
        <Suspense fallback={<Skeleton className="h-5 w-64 max-w-full" />}>
          <SignedInAs />
        </Suspense>
      </section>
      <Link href="/admin/pricing" className="block max-w-md rounded-xl transition-colors hover:bg-muted/50">
        <Card>
          <CardHeader>
            <CardTitle>Prices & rates</CardTitle>
            <CardDescription>Company details, margins, labor, installation and transport rates, supplier price list.</CardDescription>
          </CardHeader>
        </Card>
      </Link>
    </>
  );
}

async function SignedInAs() {
  const user = await requireUser(["admin"]);
  return (
    <p className="text-sm text-muted-foreground">
      Signed in as {user.fullName ?? user.email} with admin access.
    </p>
  );
}
