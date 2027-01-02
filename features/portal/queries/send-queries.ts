import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { untyped, isNotMigrated } from "@/features/hardware/queries";
import { isKitchenProject } from "@/features/projects/hub";
import { getProject } from "@/features/projects/queries/project-queries";
import { hasManualTotal } from "@/features/quotations/manual";
import { liveQuotationId } from "@/features/quotations/offer-href";
import { getQuotation, getWorkshopSettings } from "@/features/quotations/queries/quotation-queries";
import type { Database } from "@/types/database";

import type { SendChannel } from "../send";

type Client = SupabaseClient<Database>;

export type LastSent = { channel: SendChannel; at: string };

export type SendCardData = {
  projectId: string;
  customerName: string;
  phone: string | null;
  company: string;
  kitchen: boolean;
  hasTotal: boolean;
  /** The offer the card sends; null until there is one. */
  quotationId: string | null;
  /** The offer or the design has changed since it was last sent. */
  unsent: boolean;
  /** The newest link that still opens something. */
  activeLinkId: string | null;
  lastSent: LastSent | null;
};

type LinkRow = { id: string; sent_channel: SendChannel | null; sent_at: string | null; opened_at: string | null; revoked_at: string | null; expires_at: string };

async function projectLinks(supabase: Client, projectId: string): Promise<LinkRow[]> {
  const { data, error } = await untyped(supabase).from("project_links").select("id, sent_channel, sent_at, opened_at, revoked_at, expires_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(20);
  // Before the migration there are no links, and the screens still open.
  if (error && !isNotMigrated(error.code)) throw new Error("Failed to load the project's links", { cause: error });
  return (data ?? []) as LinkRow[];
}

const sentOf = (links: LinkRow[]): LastSent | null => {
  const sent = links.filter((l) => l.sent_channel && l.sent_at).sort((a, b) => b.sent_at!.localeCompare(a.sent_at!))[0];
  return sent ? { channel: sent.sent_channel!, at: sent.sent_at! } : null;
};

/** "Dërguar me WhatsApp · date" on the project. */
export async function lastSent(supabase: Client, projectId: string): Promise<LastSent | null> {
  return sentOf(await projectLinks(supabase, projectId));
}

/** For admins: the card reads the offer. Without `offerId`, the project's live offer. */
export async function getSendCard(supabase: Client, projectId: string, offerId?: string): Promise<SendCardData | null> {
  const project = await getProject(supabase, projectId);
  if (!project) return null;
  const [quotationId, settings, links, state] = await Promise.all([
    offerId ?? liveQuotationId(supabase, project.id),
    getWorkshopSettings(supabase),
    projectLinks(supabase, project.id),
    supabase.rpc("project_design_state", { p_project_id: project.id }),
  ]);
  const quotation = quotationId ? await getQuotation(supabase, quotationId) : null;
  const now = new Date().toISOString();
  return {
    projectId: project.id,
    customerName: project.customer.name,
    phone: project.customer.phone || null,
    company: settings?.companyName ?? "",
    kitchen: isKitchenProject(project.project_type, undefined),
    hasTotal: quotation ? hasManualTotal(quotation.items) : false,
    quotationId: quotation?.id ?? null,
    unsent: quotation?.status === "draft" || quotation?.status === "pending_approval" || Boolean(state.data?.[0]?.design_changed),
    activeLinkId: links.find((l) => !l.revoked_at && (l.opened_at || l.expires_at > now))?.id ?? null,
    lastSent: sentOf(links),
  };
}
