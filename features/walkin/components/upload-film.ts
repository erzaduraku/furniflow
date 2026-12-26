import { createClient } from "@/lib/supabase/client";

import { filmFolder, WALKIN_BUCKET } from "../types";

import type { FilmFile } from "./encode-film";

const PARALLEL = 4;

/** Uploads the rendered files into the version's private folder, straight from the browser. */
export async function uploadFilm(projectId: string, versionId: string, files: FilmFile[]): Promise<void> {
  const bucket = createClient().storage.from(WALKIN_BUCKET);
  const folder = filmFolder(projectId, versionId);
  const queue = [...files];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        const { error } = await bucket.upload(`${folder}/${file.name}`, file.blob, { contentType: file.blob.type, upsert: true });
        if (error) throw error;
      }
    }),
  );
}
