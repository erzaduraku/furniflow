import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectForm } from "@/features/projects/components/project-form";
import { personName } from "@/features/projects/format";
import {
  getActualPrice,
  getProject,
  getProjectPermissions,
  listAssignableStaff,
} from "@/features/projects/queries/project-queries";
import { priceToInput } from "@/features/projects/schemas/project-form";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { UNAUTHORIZED_PATH } from "@/lib/auth/routes";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ndrysho projektin" };

export default async function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project || project.deleted_at) notFound();

  const permissions = await getProjectPermissions(supabase, user, project.id);
  if (!permissions.canEdit) redirect(UNAUTHORIZED_PATH);

  const [staff, actualPrice] = await Promise.all([
    listAssignableStaff(supabase),
    permissions.isAdmin ? getActualPrice(supabase, project.id) : null,
  ]);
  // Keep the current assignee selectable even if they are not in the list (e.g. for employees).
  if (project.assignee && !staff.some((person) => person.id === project.assignee?.id)) {
    staff.push({ id: project.assignee.id, name: personName(project.assignee) });
  }

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>
          Ndrysho: {project.name} <span className="text-sm font-normal text-muted-foreground">{project.code}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ProjectForm
          isAdmin={permissions.isAdmin}
          staff={staff}
          initialCustomer={{ id: project.customer.id, name: project.customer.name, city: project.customer.city }}
          project={{ id: project.id, updatedAt: project.updated_at, status: project.status }}
          defaultValues={{
            name: project.name,
            description: project.description ?? "",
            project_type: project.project_type,
            status: project.status,
            assigned_to: project.assigned_to ?? "",
            estimated_price: priceToInput(project.internals?.estimated_price),
            actual_price: priceToInput(actualPrice),
            internal_notes: project.internals?.internal_notes ?? "",
          }}
        />
      </CardContent>
    </Card>
  );
}
