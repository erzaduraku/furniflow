import { z } from "zod";

export const STOP_KEYS = ["door", "table", "counter", "corner", "overview"] as const;
export type StopKey = (typeof STOP_KEYS)[number];

export const WALKIN_BUCKET = "walkins";
export const FILM_WIDTH = 720;
export const FILM_HEIGHT = 1280;
export const MAX_FILM_BYTES = 4 * 1024 * 1024;
export const MAX_STILL_BYTES = 200 * 1024;

/** `walkin_films.stops`: what the player needs besides the files. */
export const filmDataSchema = z.object({
  format: z.enum(["mp4", "webp"]),
  fps: z.number().positive(),
  frameCount: z.number().int().positive().max(300),
  stops: z
    .array(
      z.object({
        key: z.enum(STOP_KEYS),
        /** Frame of the film at which the camera stands on this stop. */
        frame: z.number().int().min(0),
        labels: z.array(z.string().max(200)).max(8),
      }),
    )
    .length(STOP_KEYS.length),
});
export type FilmData = z.infer<typeof filmDataSchema>;

export const stillName = (index: number) => `stop-${index + 1}.webp`;
export const frameName = (index: number) => `${String(index).padStart(4, "0")}.webp`;
export const filmFolder = (projectId: string, versionId: string) => `${projectId}/${versionId}`;
