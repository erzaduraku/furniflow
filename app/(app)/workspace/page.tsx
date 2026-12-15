import type { Metadata } from "next";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Workspace" };

export default async function WorkspacePage() {
  const user = await requireUser(STAFF_ROLES);

  return (
    <>
      <section className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">Workspace</h2>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.fullName ?? user.email}.
        </p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>No assigned projects to show yet</CardTitle>
          <CardDescription>
            Projects you are assigned to will appear here once project management is available.
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}
