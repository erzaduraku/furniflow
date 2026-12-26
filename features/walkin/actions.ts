"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { loadMaterialCatalog } from "@/features/furniture/materials/load-catalog";
import type { MaterialCatalog } from "@/features/furniture/materials/catalog";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { getRoomFurnitureLayout } from "@/features/furniture/queries/furniture-queries";
import { parseDesignSnapshot } from "@/features/portal/snapshot";
import type { RoomDocument } from "@/features/rooms/types";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { WALKIN_TEXT } from "./labels";
import { pickRoom } from "./stops";
import { filmDataSchema, filmFolder, frameName, stillName, WALKIN_BUCKET, type FilmData } from "./types";

export type FilmSource = { reviewId: string; reviewNumber: number; room: { doc: RoomDocument; layout: LayoutDocument }; catalog: MaterialCatalog };

/** What the browser renders: the latest published kitchen, plus the room's fixed objects (not part of a version). */
export async function getFilmSource(projectId: string): Promise<FilmSource | { error: string }> {
  await requireUser(STAFF_ROLES);
  const id = z.uuid().parse(projectId);
  const supabase = await createClient();
  const review = await supabase
    .from("design_reviews")
    .select("id, review_number, design_snapshot, published_at")
    .eq("project_id", id)
    .neq("status", "superseded")
    .order("review_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (review.error) return { error: WALKIN_TEXT.failed };
  if (!review.data) return { error: WALKIN_TEXT.publishFirst };
  const design = parseDesignSnapshot(review.data.design_snapshot, review.data.published_at);
  const room = design ? pickRoom(design.rooms) : null;
  if (!room) return { error: WALKIN_TEXT.noKitchen };
  // A cabinet that cannot be read would silently be missing from the client's film.
  if (room.unreadable > 0) return { error: WALKIN_TEXT.unreadable };

  const [live, catalog] = await Promise.all([getRoomFurnitureLayout(supabase, id, room.doc.id), loadMaterialCatalog(supabase)]);
  return {
    reviewId: review.data.id,
    reviewNumber: review.data.review_number,
    room: {
      doc: room.doc,
      layout: {
        projectId: id,
        roomId: room.doc.id,
        cabinets: room.layout.cabinets.map((c) => c.cabinet),
        countertops: room.layout.countertops.map((t) => t.countertop),
        objects: (live.objects ?? []).map((o) => o.object),
        materialDefaults: room.layout.materialDefaults,
      },
    },
    catalog,
  };
}

const saveSchema = z.object({ projectId: z.uuid(), reviewId: z.uuid(), data: filmDataSchema });

/** Records the uploaded film, then removes every older film of the project (Storage objects and rows). */
export async function saveWalkinFilm(input: { projectId: string; reviewId: string; data: FilmData }): Promise<{ error?: string }> {
  await requireUser(STAFF_ROLES);
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { error: WALKIN_TEXT.failed };
  const { projectId, reviewId, data } = parsed.data;
  const supabase = await createClient();
  const folder = filmFolder(projectId, reviewId);

  const saved = await supabase
    .from("walkin_films")
    .upsert(
      {
        project_id: projectId,
        design_version_id: reviewId,
        film_path: `${folder}/${data.format === "mp4" ? "film.mp4" : "frames"}`,
        poster_path: `${folder}/poster.webp`,
        stops: data,
        created_at: new Date().toISOString(),
      },
      { onConflict: "design_version_id" },
    )
    .select("is_stale")
    .single();
  if (saved.error) return { error: WALKIN_TEXT.failed };

  // A version published while the film was rendering makes it old: the client will not see it; keep what is there.
  if (saved.data.is_stale) return { error: `${WALKIN_TEXT.stale} · ${WALKIN_TEXT.recreate}` };

  const keep = new Set([
    `${folder}/poster.webp`,
    ...data.stops.map((_, i) => `${folder}/${stillName(i)}`),
    ...(data.format === "mp4" ? [`${folder}/film.mp4`] : Array.from({ length: data.frameCount }, (_, i) => `${folder}/frames/${frameName(i)}`)),
  ]);
  const stale = (await listFiles(supabase, projectId)).filter((path) => !keep.has(path));
  const removed = stale.length > 0 ? await supabase.storage.from(WALKIN_BUCKET).remove(stale) : null;
  // Rows go only after their files: a failed removal is retried by the next film.
  if (removed?.error) console.error("walk-in cleanup failed", removed.error);
  else await supabase.from("walkin_films").delete().eq("project_id", projectId).neq("design_version_id", reviewId);

  return {};
}

/** Every file under a folder of the walk-in bucket (Storage lists one level at a time). */
async function listFiles(supabase: SupabaseClient, folder: string): Promise<string[]> {
  const { data, error } = await supabase.storage.from(WALKIN_BUCKET).list(folder, { limit: 1000 });
  if (error) {
    console.error("walk-in cleanup failed", error);
    return [];
  }
  const nested = await Promise.all(data.map((entry) => (entry.id ? [`${folder}/${entry.name}`] : listFiles(supabase, `${folder}/${entry.name}`))));
  return nested.flat();
}
