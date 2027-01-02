import type { SupabaseClient } from "@supabase/supabase-js";

import { countCabinets } from "@/features/furniture/queries/furniture-queries";
import { isKitchenProject } from "@/features/projects/hub";
import { getProject } from "@/features/projects/queries/project-queries";
import { dbMessageSq } from "@/lib/i18n/db-messages";
import type { Database } from "@/types/database";

import { STAFF_PORTAL } from "../labels";

type Client = SupabaseClient<Database>;

/** Project stages in which publish_design_review accepts a design. */
export const PUBLISHABLE_STATUSES = new Set(["draft", "designing", "waiting_for_client_approval", "approved"]);

/** A kitchen project with nothing to show the client yet. */
export async function isEmptyKitchen(supabase: Client, projectId: string): Promise<boolean> {
  const [project, rooms] = await Promise.all([
    supabase.from("projects").select("project_type").eq("id", projectId).maybeSingle(),
    supabase.from("rooms").select("id, room_type").eq("project_id", projectId).is("deleted_at", null).order("sort_order").order("created_at"),
  ]);
  if (project.error ?? rooms.error) throw new Error("Failed to check the kitchen", { cause: project.error ?? rooms.error });
  const list = rooms.data ?? [];
  if (!isKitchenProject(project.data?.project_type, list[0]?.room_type)) return false;
  // Furniture of another room does not make the kitchen ready, unless the project is about more than the kitchen.
  const kitchens = project.data?.project_type === "kitchen" ? list.filter((r) => r.room_type === "kitchen") : [];
  const ids = (kitchens.length > 0 ? kitchens : list).map((r) => r.id);
  return ids.length === 0 || (await countCabinets(supabase, ids)) === 0;
}

/** Why today's design cannot be published; asked before the offer is marked sent. */
export async function publishBlocker(supabase: Client, projectId: string): Promise<string | null> {
  const project = await getProject(supabase, projectId);
  if (!project || project.deleted_at) return STAFF_PORTAL.cannotPublish.archived;
  if (!PUBLISHABLE_STATUSES.has(project.status)) return STAFF_PORTAL.cannotPublish.stage;
  if (await isEmptyKitchen(supabase, projectId)) return STAFF_PORTAL.errors.noCabinets;
  const { count, error } = await supabase.from("rooms").select("id", { count: "exact", head: true }).eq("project_id", projectId).is("deleted_at", null);
  if (error) throw new Error("Failed to count the rooms", { cause: error });
  return count ? null : dbMessageSq("The project has no room design to publish", STAFF_PORTAL.errors.publishFailed);
}
