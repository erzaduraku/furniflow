import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Box } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CABINET_DEFINITIONS } from "@/engines/cabinet";
import { CreateCabinetForm } from "@/features/furniture/components/create-cabinet-form";
import { listFurniture } from "@/features/furniture/queries/furniture-queries";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Furniture" };

export default async function ProjectFurniturePage({ params }: PageProps<"/projects/[id]/furniture">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const [permissions, all] = await Promise.all([getProjectPermissions(supabase, user, project.id), listFurniture(supabase, project.id)]);
  const canEdit = permissions.canEdit && !project.deleted_at;
  // Fillers follow the cabinet next to them: they are changed in the kitchen, not here.
  const items = all.filter((item) => !item.cabinetType.endsWith("_filler"));

  return (
    <>
      <Link href={`/projects/${project.id}`} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {project.name}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Furniture</h1>
        <p className="text-sm text-muted-foreground">{project.code} · Parametric cabinets with calculated parts, in millimeters.</p>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Box className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">No cabinets yet</p>
            <p className="text-sm text-muted-foreground">{canEdit ? "Create the first cabinet below." : "Cabinets appear here once a designer adds them."}</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/projects/${project.id}/furniture/${item.id}`} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <Card className="transition-colors hover:bg-muted/50">
                  <CardHeader>
                    <CardTitle className="text-base">{item.name}</CardTitle>
                    <CardDescription>
                      {CABINET_DEFINITIONS[item.cabinetType]?.label ?? item.cabinetType} · {item.widthMm} × {item.heightMm} × {item.depthMm} mm · {item.partCount} parts
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle>New cabinet</CardTitle>
            <CardDescription>Starts from the type&apos;s default dimensions; every parameter can be changed in the configurator.</CardDescription>
          </CardHeader>
          <CardContent>
            <CreateCabinetForm projectId={project.id} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
