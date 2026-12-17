"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createProductionOrder, scheduleInstallation } from "@/features/production/actions/production-actions";
import { zonedLocalToIso } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";

import { HUB_LABELS } from "../labels";

const L = HUB_LABELS.next.production;

// Installation window used when only a day is chosen in the hub; the time can be changed on the order.
const INSTALLATION_START = "08:00";
const INSTALLATION_END = "16:00";

const inputSchema = z.object({
  projectId: z.uuid(),
  assigneeId: z.union([z.literal(""), z.uuid()]),
  installationDate: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
});

export type SendToWorkshopResult = { ok: true; orderId: string; warning?: string } | { ok: false; error: string };

/** "Dërgo në punëtori": creates the production order (existing rules) and, with a date, schedules the installation. */
export async function sendToWorkshop(input: unknown): Promise<SendToWorkshopResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: L.notAllowed };
  const { projectId, assigneeId, installationDate } = parsed.data;

  const created = await createProductionOrder({ projectId, priority: "normal", assignedTo: assigneeId || null });
  if (!created.ok) return { ok: false, error: created.error };

  let warning: string | undefined;
  if (installationDate) {
    const supabase = await createClient();
    const { data: project } = await supabase.from("projects").select("site_address").eq("id", projectId).maybeSingle();
    const start = zonedLocalToIso(installationDate, INSTALLATION_START);
    const end = zonedLocalToIso(installationDate, INSTALLATION_END);
    if (!project?.site_address || !start || !end) {
      warning = L.installationFailed(L.missingAddress);
    } else {
      const scheduled = await scheduleInstallation(created.id, {
        plannedStart: start,
        plannedEnd: end,
        address: project.site_address,
        status: "planned",
        team: [],
      });
      if (!scheduled.ok) warning = L.installationFailed(scheduled.error);
    }
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/calendar");
  return { ok: true, orderId: created.id, warning };
}
