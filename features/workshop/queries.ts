import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import { generateCabinet, getProfile, type CabinetCategory, type GeneratedCabinet } from "@/engines/cabinet";
import { hashString, stableStringify, type ManufacturingResult } from "@/engines/manufacturing";
import { readRoomMaterialDefaults } from "@/features/furniture/materials/validity";
import { getSnapshot } from "@/features/manufacturing/queries/manufacturing-queries";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import { buildComponents, designCategories, type WorkshopComponent } from "./logic/parts";

type Client = SupabaseClient<Database>;

export type WorkshopOrder = {
  id: string;
  number: string;
  project: { id: string; name: string };
  components: WorkshopComponent[];
  /** Null when the caller may not read the order's manufacturing snapshot. */
  result: ManufacturingResult | null;
};

/** The order and its components, from the order's own manufacturing snapshot (RLS applies). */
export const loadWorkshopOrder = cache(async (orderId: string): Promise<WorkshopOrder | null> => {
  if (!uuidSchema.safeParse(orderId).success) return null;
  const supabase = await createClient();
  const { data: order, error } = await supabase
    .from("production_orders")
    .select("id, order_number, manufacturing_snapshot_id, project:projects!production_orders_project_id_fkey(id, name)")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error("Failed to load the production order", { cause: error });
  if (!order?.project) return null;

  const [{ snapshot }, items] = await Promise.all([
    getSnapshot(supabase, order.project.id, order.manufacturing_snapshot_id),
    supabase.from("furniture_items").select("id, category").eq("project_id", order.project.id),
  ]);
  if (items.error) throw new Error("Failed to load the order's cabinets", { cause: items.error });
  let categories = new Map(items.data.map((r) => [r.id, r.category as CabinetCategory]));
  // A cabinet deleted after the order keeps its code: its category is still in the approved design.
  if (snapshot?.result.cuttingList.some((r) => r.partType !== "countertop" && !categories.has(r.instanceId))) {
    const reviews = await supabase.from("design_reviews").select("design_snapshot").eq("project_id", order.project.id).order("review_number", { ascending: false }).limit(10);
    if (reviews.error) throw new Error("Failed to load the approved designs", { cause: reviews.error });
    categories = new Map([...designCategories(reviews.data.map((r) => r.design_snapshot)), ...categories]);
  }
  return {
    id: order.id,
    number: order.order_number,
    project: order.project,
    components: snapshot ? buildComponents(snapshot.result, categories) : [],
    result: snapshot?.result ?? null,
  };
});

export type ComponentDrawing = {
  cabinet: GeneratedCabinet;
  groovedBack: { depth: number; setback: number; top: boolean } | null;
};

/**
 * Geometry of one component for the pictures. The snapshot has sizes but no positions, so the cabinet is generated
 * from its stored configuration and only used when every part still has the order's size.
 */
export async function loadDrawing(supabase: Client, order: WorkshopOrder, component: WorkshopComponent): Promise<{ drawing: ComponentDrawing | null; changed: boolean }> {
  const none = { drawing: null, changed: false };
  if (component.parts[0]?.type === "countertop") return none;
  const { data } = await supabase.from("furniture_items").select("config, room_id").eq("project_id", order.project.id).eq("id", component.id).maybeSingle();
  if (!data) return { drawing: null, changed: true };
  const room = data.room_id ? await supabase.from("rooms").select("material_defaults").eq("id", data.room_id).maybeSingle() : null;
  const generated = generateCabinet(data.config, { room: readRoomMaterialDefaults(room?.data?.material_defaults) });
  if (!generated.ok) return { drawing: null, changed: true };

  const { cabinet } = generated;
  const panels = new Map(cabinet.parts.filter((p) => p.kind === "panel").map((p) => [`${component.id}:${p.key}`, p]));
  const same =
    panels.size === component.pieces &&
    component.parts.every((part) => part.partIds.every((id) => {
      const p = panels.get(id);
      return p?.cutLength === part.length && p.cutWidth === part.width && p.thickness === part.thickness;
    }));
  if (!same) return { drawing: null, changed: true };

  const back = getProfile(cabinet.profileId)?.back;
  const groovedBack = back?.mode === "grooved" ? { depth: back.grooveDepth, setback: back.setback, top: cabinet.parts.some((p) => p.type === "top") } : null;
  return { drawing: { cabinet, groovedBack }, changed: false };
}

/** Bump when the step pictures change (camera, colours, steps): older cached images are then ignored. */
const PICTURE_VERSION = 1;

/** Storage paths of the six step pictures; the same geometry and materials always give the same paths. */
export function stepPicturePaths(projectId: string, cabinet: GeneratedCabinet): string[] {
  const look = cabinet.parts.map((p) => [p.key, p.position, p.size, p.materialId, p.finishColor]);
  const hash = hashString(stableStringify({ version: PICTURE_VERSION, look }));
  return [1, 2, 3, 4, 5, 6].map((n) => `${projectId}/montimi/${hash}-${n}.webp`);
}

export async function signStepPictures(supabase: Client, paths: string[]): Promise<(string | null)[]> {
  const { data } = await supabase.storage.from("project-renders").createSignedUrls(paths, 3600);
  return paths.map((path) => data?.find((d) => d.path === path && !d.error)?.signedUrl ?? null);
}
