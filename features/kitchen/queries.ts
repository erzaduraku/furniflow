import "server-only";

import { notFound } from "next/navigation";

import { loadMaterialCatalog } from "@/features/furniture/materials/load-catalog";
import { loadActivePriceList, loadHardwareRules } from "@/features/hardware/queries";
import { countCabinets, getRoomFurnitureLayout } from "@/features/furniture/queries/furniture-queries";
import { loadManufacturingCatalog } from "@/features/manufacturing/queries/manufacturing-queries";
import { kitchenRoomOf } from "@/features/projects/hub";
import { getProject, getProjectPermissions } from "@/features/projects/queries/project-queries";
import { offerHrefForProject } from "@/features/quotations/offer-href";
import { getRoomDocument, listRooms } from "@/features/rooms/queries/room-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { DEFAULT_FILLER_RULES } from "@/lib/kitchen/filler-rules";
import { createClient } from "@/lib/supabase/server";

import { listOwnComponents } from "./own-components";
import type { KitchenPricing } from "./price";

export type WizardProject = { id: string; code: string | null; name: string; canEdit: boolean; isAdmin: boolean };

async function loadProject(projectId: string) {
  const user = await requireUser(STAFF_ROLES);
  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project) notFound();
  const permissions = await getProjectPermissions(supabase, user, project.id);
  const wizard: WizardProject = {
    id: project.id,
    code: project.code,
    name: project.name,
    canEdit: permissions.canEdit && !project.deleted_at,
    isAdmin: permissions.isAdmin,
  };
  return { supabase, project: wizard };
}

/** The project and the kitchen it already has, if any. */
export async function loadKitchenStart(projectId: string) {
  const { supabase, project } = await loadProject(projectId);
  const kitchens = (await listRooms(supabase, project.id)).filter((r) => r.roomType === "kitchen");
  // The same kitchen as in the project hub.
  const counted = kitchens.length > 1 ? await Promise.all(kitchens.map(async (r) => ({ ...r, cabinetCount: await countCabinets(supabase, [r.id]) }))) : kitchens.map((r) => ({ ...r, cabinetCount: 0 }));
  return { project, kitchenId: kitchenRoomOf(counted)?.id ?? null };
}

/** Everything the wizard needs, read once: the steps share it in the browser. */
export async function loadKitchen(projectId: string, roomId: string) {
  const { supabase, project } = await loadProject(projectId);
  const [room, catalog] = await Promise.all([getRoomDocument(supabase, project.id, roomId), loadMaterialCatalog(supabase)]);
  if (!room) notFound();
  const { unreadable, ...layout } = await getRoomFurnitureLayout(supabase, project.id, room.doc.id);
  const [pricing, upgradeFillers, own] = await Promise.all([loadPricing(supabase, project), isUnpublished(supabase, project.id), listOwnComponents(supabase)]);
  return { project, room, catalog, layout, unreadable, pricing, upgradeFillers, own };
}

/** No client has seen a version of the design yet. Opening one that was published must not change it. */
export async function isUnpublished(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string): Promise<boolean> {
  const { data, error } = await supabase.from("design_reviews").select("id").eq("project_id", projectId).limit(1);
  return !error && data.length === 0;
}

export type KitchenData = Awaited<ReturnType<typeof loadKitchen>>;

/** Everything the hardware list needs, computed with in the browser. Supplier prices and the quotation are admin data. */
export async function loadPricing(supabase: Awaited<ReturnType<typeof createClient>>, project: { id: string; isAdmin: boolean }): Promise<KitchenPricing> {
  const [{ catalog }, list, rules, offerHref] = await Promise.all([
    loadManufacturingCatalog(supabase),
    loadActivePriceList(supabase),
    loadHardwareRules(supabase),
    project.isAdmin ? offerHrefForProject(supabase, project.id) : undefined,
  ]);
  const fillers = rules?.newCabinets ? { ...(rules.fillers ?? DEFAULT_FILLER_RULES), newCabinets: rules.newCabinets } : rules?.fillers;
  const base = { catalog, offerHref, ...(fillers ? { fillers } : {}), ...(list && rules ? { priceList: project.isAdmin ? list.items : list.items.map((i) => ({ ...i, price: null })), choice: rules.choice, ...(rules.hinges ? { hinges: rules.hinges } : {}) } : {}) };
  return base;
}
