import type { Metadata } from "next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectForm } from "@/features/projects/components/project-form";
import { getCustomerOption, listAssignableStaff } from "@/features/projects/queries/project-queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New project" };

/** Project creation (admins). `?customer=<id>` preselects an active customer. */
export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  await requireUser(["admin"]);
  const { customer: customerParam } = await searchParams;
  const supabase = await createClient();
  const [customer, staff] = await Promise.all([
    typeof customerParam === "string" ? getCustomerOption(supabase, customerParam) : null,
    listAssignableStaff(supabase),
  ]);

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>New project</CardTitle>
        <CardDescription>
          Every project belongs to one existing customer. A project code is generated automatically.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ProjectForm isAdmin staff={staff} initialCustomer={customer} />
      </CardContent>
    </Card>
  );
}
