import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, LayoutTemplate } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WizardLink } from "@/features/kitchen/components/wizard-link";
import { stepPath } from "@/features/kitchen/steps";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { CreateRoomForm } from "@/features/rooms/components/create-room-form";
import { formatMm, ROOM_TYPE_LABELS } from "@/features/rooms/format";
import { listRooms } from "@/features/rooms/queries/room-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dhomat" };

export default async function ProjectRoomsPage({ params }: PageProps<"/projects/[id]/rooms">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const supabase = await createClient();
  const project = await getProject(supabase, id);
  if (!project) notFound();

  const [permissions, rooms] = await Promise.all([getProjectPermissions(supabase, user, project.id), listRooms(supabase, project.id)]);
  const canEdit = permissions.canEdit && !project.deleted_at;

  return (
    <>
      <Link href={`/projects/${project.id}`} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {project.name}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dhomat</h1>
        <p className="text-sm text-muted-foreground">
          {project.code} · Planet e dhomave me mure, hapje dhe pengesa, në milimetra.
        </p>
      </div>

      {rooms.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <LayoutTemplate className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">Ende nuk ka dhoma</p>
            <p className="text-sm text-muted-foreground">{canEdit ? "Krijo dhomën e parë më poshtë." : "Dhomat shfaqen këtu pasi t’i shtojë projektuesi."}</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <li key={room.id}>
              <WizardLink href={room.roomType === "kitchen" ? stepPath(project.id, room.id, "dhoma") : `/projects/${project.id}/rooms/${room.id}`} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <Card className="transition-colors hover:bg-muted/50">
                  <CardHeader>
                    <CardTitle className="text-base">{room.name}</CardTitle>
                    <CardDescription>
                      {ROOM_TYPE_LABELS[room.roomType]} · {room.wallCount} mure · lartësia {formatMm(room.ceilingHeightMm)}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </WizardLink>
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle>Dhomë e re</CardTitle>
            <CardDescription>Shkruaj masat e brendshme. Muret, dyert, dritaret dhe pengesat ndryshohen te editori i dhomës.</CardDescription>
          </CardHeader>
          <CardContent>
            <CreateRoomForm projectId={project.id} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
