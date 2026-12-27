import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CabinetConfigurator } from "@/features/furniture/components/cabinet-configurator";
import { getFurnitureItem } from "@/features/furniture/queries/furniture-queries";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Konfiguruesi i kutisë" };

export default async function CabinetConfiguratorPage({ params }: PageProps<"/projects/[id]/furniture/[itemId]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id, itemId } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const [permissions, item] = await Promise.all([getProjectPermissions(supabase, user, project.id), getFurnitureItem(supabase, project.id, itemId)]);
  if (!item) notFound();

  return (
    <CabinetConfigurator
      key={item.updatedAt}
      item={item}
      canEdit={permissions.canEdit && !project.deleted_at}
      backHref={`/projects/${project.id}/furniture`}
      projectName={project.name}
    />
  );
}
