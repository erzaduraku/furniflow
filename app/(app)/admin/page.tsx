import type { Metadata } from "next";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Administration" };

export default async function AdminPage() {
  const user = await requireUser(["admin"]);

  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Administration</h2>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.fullName ?? user.email} with admin access.
        </p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>No admin tools yet</CardTitle>
          <CardDescription>
            Workshop settings and user management will be added here in a later phase.
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}
