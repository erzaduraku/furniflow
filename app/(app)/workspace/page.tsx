import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Hapësira e punës" };

export default function WorkspacePage() {
  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Hapësira e punës</h2>
        <Suspense fallback={<Skeleton className="h-5 w-64 max-w-full" />}>
          <SignedInAs />
        </Suspense>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Ende nuk ke projekte të caktuara</CardTitle>
          <CardDescription>
            Projektet që të caktohen do të shfaqen këtu.
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}

async function SignedInAs() {
  const user = await requireUser(STAFF_ROLES);
  return (
    <p className="text-sm text-muted-foreground">
      Ke hyrë si {user.fullName ?? user.email}.
    </p>
  );
}
