import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FurnitureLayoutEditor } from "@/features/furniture/components/layout-editor/furniture-layout-editor";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { getPublishedDesign } from "@/features/portal/queries/portal-queries";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "3D view" };

/**
 * The existing furniture 3D viewer (orbit, camera views, presentation, walkthrough, dimensions, fullscreen) in read-only
 * mode, fed with a published design version. `canEdit` is false and clients have no write access to design tables.
 */
export default async function ClientViewerPage({ params, searchParams }: PageProps<"/portal/projects/[id]/viewer">) {
  await requireUser(["client"]);
  const { id } = await params;
  const { room: roomId, version } = await searchParams;
  const reviewNumber = typeof version === "string" && /^\d{1,6}$/.test(version) ? Number(version) : undefined;
  const supabase = await createClient();
  const published = await getPublishedDesign(supabase, id, reviewNumber);
  if (!published?.design) notFound();
  const room = published.design.rooms.find((r) => r.doc.id === roomId) ?? published.design.rooms[0];
  if (!room) notFound();
  const projectHref = `/portal/projects/${published.project.id}`;

  return (
    <FurnitureLayoutEditor
      room={room.doc}
      layout={room.layout}
      unreadable={room.unreadable}
      catalog={PREVIEW_CATALOG}
      canEdit={false}
      backHref={`${projectHref}?version=${published.reviewNumber}`}
      configuratorHref={projectHref}
      title={`${published.project.name} / ${room.doc.name} / Design v${published.reviewNumber}`}
    />
  );
}
