import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/types/database";

import { filmDataSchema, frameName, stillName, WALKIN_BUCKET, type FilmData } from "./types";

type Client = SupabaseClient<Database>;

/** Signed URLs live long enough to load the page's files once. */
const SIGNED_SECONDS = 600;

export type WalkinStatus = {
  /** Latest published version that was not withdrawn; null = nothing to film yet. */
  reviewNumber: number | null;
  state: "none" | "current" | "stale";
};

export async function getWalkinStatus(supabase: Client, projectId: string): Promise<WalkinStatus> {
  const [review, films] = await Promise.all([
    supabase.from("design_reviews").select("review_number").eq("project_id", projectId).neq("status", "superseded").order("review_number", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("walkin_films").select("is_stale").eq("project_id", projectId),
  ]);
  if (review.error ?? films.error) throw new Error("Failed to load the walk-in film status", { cause: review.error ?? films.error });
  const rows = films.data ?? [];
  return {
    reviewNumber: review.data?.review_number ?? null,
    state: rows.some((f) => !f.is_stale) ? "current" : rows.length > 0 ? "stale" : "none",
  };
}

type FilmRow = { film_path: string; poster_path: string; stops: unknown; review_status: string };

export async function hasPortalWalkin(supabase: Client, projectId: string): Promise<boolean> {
  const { data } = await supabase.rpc("portal_walkin_film", { p_project_id: projectId });
  return data !== null;
}

export type PortalWalkin = {
  data: FilmData;
  /** Status of the filmed version: only "awaiting_approval" can still be approved. */
  reviewStatus: string;
  posterUrl: string;
  stillUrls: string[];
  /** MP4 film, or (webp fallback) one URL per frame. */
  filmUrl: string | null;
  frameUrls: string[];
};

/** The current film of a project as the client may see it; null when there is none. */
export async function getPortalWalkin(supabase: Client, projectId: string): Promise<PortalWalkin | null> {
  if (!z.uuid().safeParse(projectId).success) return null;
  const { data: json, error } = await supabase.rpc("portal_walkin_film", { p_project_id: projectId });
  if (error) throw new Error("Failed to load the walk-in film", { cause: error });
  if (!json) return null;
  const film = json as unknown as FilmRow;
  const data = filmDataSchema.safeParse(film.stops);
  if (!data.success) return null;

  const folder = film.poster_path.slice(0, film.poster_path.lastIndexOf("/"));
  const stills = data.data.stops.map((_, i) => `${folder}/${stillName(i)}`);
  const media = data.data.format === "mp4" ? [film.film_path] : Array.from({ length: data.data.frameCount }, (_, i) => `${film.film_path}/${frameName(i)}`);
  const signed = await supabase.storage.from(WALKIN_BUCKET).createSignedUrls([film.poster_path, ...stills, ...media], SIGNED_SECONDS);
  const urls = (signed.data ?? []).flatMap((s) => (s.signedUrl && !s.error ? [s.signedUrl] : []));
  if (urls.length !== 1 + stills.length + media.length) throw new Error("Failed to sign the walk-in files", { cause: signed.error });
  const mediaUrls = urls.slice(1 + stills.length);

  return {
    data: data.data,
    reviewStatus: film.review_status,
    posterUrl: urls[0],
    stillUrls: urls.slice(1, 1 + stills.length),
    filmUrl: data.data.format === "mp4" ? mediaUrls[0] : null,
    frameUrls: data.data.format === "webp" ? mediaUrls : [],
  };
}
