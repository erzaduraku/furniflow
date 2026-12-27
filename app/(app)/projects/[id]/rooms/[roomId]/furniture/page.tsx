import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FurnitureLayoutEditor } from "@/features/furniture/components/layout-editor/furniture-layout-editor";
import { loadMaterialCatalog } from "@/features/furniture/materials/load-catalog";
import { getRoomFurnitureLayout } from "@/features/furniture/queries/furniture-queries";
import { isUnpublished, loadPricing } from "@/features/kitchen/queries";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { getRoomDocument } from "@/features/rooms/queries/room-queries";
import { CreateFilmButton } from "@/features/walkin/components/create-film-button";
import { getWalkinStatus } from "@/features/walkin/queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Editori i mobilieve" };

export default async function FurnitureEditorPage({ params }: PageProps<"/projects/[id]/rooms/[roomId]/furniture">) {
  const user = await requireUser(STAFF_ROLES);
  const { id, roomId } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const [permissions, room, catalog] = await Promise.all([
    getProjectPermissions(supabase, user, project.id),
    getRoomDocument(supabase, project.id, roomId),
    loadMaterialCatalog(supabase),
  ]);
  if (!room) notFound();
  const canEdit = permissions.canEdit && !project.deleted_at;
  const [{ unreadable, ...layout }, pricing, upgradeFillers, walkin] = await Promise.all([
    getRoomFurnitureLayout(supabase, project.id, room.doc.id),
    loadPricing(supabase, { id: project.id, isAdmin: permissions.isAdmin }),
    canEdit ? isUnpublished(supabase, project.id) : false,
    canEdit ? getWalkinStatus(supabase, project.id) : null,
  ]);

  return (
    <FurnitureLayoutEditor
      room={room.doc}
      layout={layout}
      unreadable={unreadable}
      catalog={catalog}
      canEdit={canEdit}
      filmAction={walkin && <CreateFilmButton projectId={project.id} status={walkin} />}
      backHref={`/projects/${project.id}/rooms/${room.doc.id}?view=3d`}
      configuratorHref={`/projects/${project.id}/furniture`}
      title={`${project.name} / ${room.doc.name} / Mobiliet`}
      pricing={pricing}
      upgradeFillers={upgradeFillers}
      // With typed prices the estimate knows no quotation: go to the project's list, which also creates one.
      offerHref={pricing.manual ? `/quotations?project=${project.id}&view=all` : pricing.offer?.quotationId ? `/quotations/${pricing.offer.quotationId}` : `/quotations/new?project=${project.id}`}
    />
  );
}
