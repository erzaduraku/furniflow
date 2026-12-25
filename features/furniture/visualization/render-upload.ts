import type { SupabaseClient } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";

/*
 * "Ruaj foto": the render made in the browser is scaled to at most 1600 px, compressed to webp (about 300 KB) and
 * stored under the project's folder, with one row in `project_renders`.
 */

export const RENDER_MAX_EDGE = 1600;
export const RENDER_TARGET_BYTES = 300 * 1024;
const QUALITIES = [0.85, 0.75, 0.65, 0.5];

export function fitWithin(width: number, height: number, maxEdge = RENDER_MAX_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(width, height, 1));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export async function toWebp(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let out: Blob | null = null;
  for (const quality of QUALITIES) {
    out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (out && out.size <= RENDER_TARGET_BYTES) break;
  }
  if (!out || out.type !== "image/webp") throw new Error("webp");
  return out;
}

export async function saveRender(image: Blob, target: { projectId: string; roomId: string; label: string }): Promise<void> {
  const webp = await toWebp(image);
  // `project_renders` is not in the generated types until the prompt 3 migration is applied.
  const db = createClient() as unknown as SupabaseClient;
  const path = `${target.projectId}/${crypto.randomUUID()}.webp`;
  const upload = await db.storage.from("project-renders").upload(path, webp, { contentType: "image/webp" });
  if (upload.error) throw upload.error;
  const row = await db.from("project_renders").insert({ project_id: target.projectId, room_id: target.roomId, path, label: target.label });
  if (row.error) {
    await db.storage.from("project-renders").remove([path]);
    throw row.error;
  }
}
