import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { countCabinets } from "@/features/furniture/queries/furniture-queries";
import { stepPath } from "@/features/kitchen/steps";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { RoomEditor } from "@/features/rooms/components/room-editor";
import { getRoomDocument } from "@/features/rooms/queries/room-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Editori i dhomës" };

export default async function RoomEditorPage({ params, searchParams }: PageProps<"/projects/[id]/rooms/[roomId]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id, roomId } = await params;
  const { draw, view } = await searchParams;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const [permissions, room] = await Promise.all([getProjectPermissions(supabase, user, project.id), getRoomDocument(supabase, project.id, roomId)]);
  if (!room) notFound();

  const furnitureHref =
    room.doc.roomType === "kitchen"
      ? stepPath(project.id, room.doc.id, (await countCabinets(supabase, [room.doc.id])) > 0 ? "rregullo" : "kuzhina")
      : `/projects/${project.id}/rooms/${room.doc.id}/furniture`;

  return (
    <RoomEditor
      doc={room.doc}
      updatedAt={room.updatedAt}
      canEdit={permissions.canEdit && !project.deleted_at}
      startDrawing={draw === "1"}
      initialView={view === "3d" || view === "split" ? view : "2d"}
      backHref={`/projects/${project.id}/rooms`}
      projectName={project.name}
      furnitureHref={furnitureHref}
    />
  );
}
