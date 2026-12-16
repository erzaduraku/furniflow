import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FurnitureLayoutEditor } from "@/features/furniture/components/layout-editor/furniture-layout-editor";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { getRoomFurnitureLayout } from "@/features/furniture/queries/furniture-queries";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { getRoomDocument } from "@/features/rooms/queries/room-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Furniture editor" };

export default async function FurnitureEditorPage({ params }: PageProps<"/projects/[id]/rooms/[roomId]/furniture">) {
  const user = await requireUser(STAFF_ROLES);
  const { id, roomId } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const [permissions, room] = await Promise.all([getProjectPermissions(supabase, user, project.id), getRoomDocument(supabase, project.id, roomId)]);
  if (!room) notFound();
  const { unreadable, ...layout } = await getRoomFurnitureLayout(supabase, project.id, room.doc.id);

  return (
    <FurnitureLayoutEditor
      room={room.doc}
      layout={layout}
      unreadable={unreadable}
      catalog={PREVIEW_CATALOG}
      canEdit={permissions.canEdit && !project.deleted_at}
      backHref={`/projects/${project.id}/rooms/${room.doc.id}?view=3d`}
      configuratorHref={`/projects/${project.id}/furniture`}
      title={`${project.name} / ${room.doc.name} / Furniture`}
    />
  );
}
