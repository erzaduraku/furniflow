"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { untyped, isNotMigrated } from "@/features/hardware/queries";
import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { getProject } from "@/features/projects/queries/project-queries";
import { changeQuotationStatus, openProjectOffer, previewIncludedLines, saveQuotationDraft, setQuotationShared } from "@/features/quotations/actions/quotation-actions";
import { MANUAL_LABELS } from "@/features/quotations/labels";
import { hasManualTotal, isIncludedItem, isTotalItem } from "@/features/quotations/manual";
import { defaultPricingConfig, getQuotation, getWorkshopSettings, type QuotationDetails } from "@/features/quotations/queries/quotation-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { dbMessageSq } from "@/lib/i18n/db-messages";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

import { generateInvitationToken, hashInvitationToken } from "../invitations";
import { SEND_LABELS as L } from "../labels";
import { publishBlocker } from "../queries/publishable";
import { linkExpiry, linkPath, SEND_CHANNELS } from "../send";
import { publishDesignReview } from "./client-management-actions";

// "Dërgoja klientit" (admins): whoever holds a link answers as the client, so the database lets only admins make one.

type Client = Awaited<ReturnType<typeof createClient>>;
type Failure = { ok: false; error: string };

const SENT = ["sent", "viewed", "accepted"];
const today = () => new Date().toISOString().slice(0, 10);

async function isAdmin() {
  const user = await getCurrentUser();
  return Boolean(user?.isActive && user.roles.includes("admin"));
}

const fail = (step: keyof typeof L.steps, error: string): Failure => ({ ok: false, error: `${L.steps[step]}: ${error}` });

function refresh(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/client`);
}

/** Puts the typed total and today's "Çka përfshihet" into a draft; saves only when something changed. */
async function readyDraft(supabase: Client, q: QuotationDetails, total: string | undefined): Promise<{ ok: true; updatedAt: string } | Failure> {
  const needsTotal = !hasManualTotal(q.items);
  if (needsTotal && !total) return { ok: false, error: MANUAL_LABELS.totalRequired };
  const included = await previewIncludedLines(q.id);
  if (!included.ok) return { ok: false, error: included.error };
  if (!needsTotal && included.snapshotId === q.manufacturingSnapshotId) return { ok: true, updatedAt: q.updatedAt };

  const settings = await getWorkshopSettings(supabase);
  const pricing = q.internal.pricing ?? (settings ? defaultPricingConfig(settings) : null);
  const kept = q.items
    .filter((i) => !isIncludedItem(i))
    .map((i) => ({ id: i.id, description: i.description, category: i.category, quantity: i.quantity, unit: i.unit, unitPrice: needsTotal && isTotalItem(i) ? total! : i.unitPrice, unitCost: i.unitCost, sourceReference: i.sourceReference, costSource: i.costSource }));
  const saved = await saveQuotationDraft(
    q.id,
    q.updatedAt,
    { items: [...kept, ...included.items], discountType: q.discountType, discountValue: q.discountValue, taxRate: null, validUntil: q.validUntil, notes: q.notes, terms: q.terms, internalNotes: q.internal.internalNotes, pricing },
    included.snapshotId,
  );
  return saved.ok ? { ok: true, updatedAt: saved.updatedAt } : { ok: false, error: saved.error };
}

const prepareSchema = z.object({
  projectId: uuidSchema,
  /** The offer the card was shown for; without it, the project's live offer. */
  quotationId: uuidSchema.optional(),
  total: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().replace(",", ".") : undefined), z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, L.totalInvalid).optional()),
});

/**
 * Everything in order: offer, workshop data, "sent" and shared, design version, link. Each step looks at what is already
 * done, so pressing again after a failure makes no second offer and no second version. The link is always a new one.
 */
export async function prepareClientLink(input: unknown): Promise<{ ok: true; path: string; linkId: string } | Failure> {
  if (!(await isAdmin())) return { ok: false, error: L.adminAction };
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? L.totalInvalid };
  const { projectId, quotationId, total } = parsed.data;
  const supabase = await createClient();

  const opened = quotationId ? ({ ok: true, id: quotationId } as const) : await openProjectOffer(projectId);
  if (!opened.ok) return fail("offer", opened.error);
  const q = await getQuotation(supabase, opened.id);
  if (!q || q.project.id !== projectId || q.supersededAt || q.archivedAt) return fail("offer", L.offerClosed);
  const unsent = q.status === "draft" || q.status === "pending_approval";
  if (!unsent && !SENT.includes(q.status)) return fail("offer", L.offerClosed);
  // The database refuses an acceptance after this date.
  if (!unsent && q.status !== "accepted" && q.validUntil && q.validUntil < today()) return fail("offer", L.offerExpired);

  const [state, latest] = await Promise.all([
    supabase.rpc("project_design_state", { p_project_id: projectId }),
    supabase.from("design_reviews").select("quotation_id").eq("project_id", projectId).order("review_number", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (state.error || latest.error) return fail("design", L.failed);
  const published = Boolean(latest.data) && !state.data?.[0]?.design_changed && latest.data?.quotation_id === q.id;
  if (!published) {
    // The client would approve a new design with the old price.
    if (!unsent && q.manufacturingSnapshotId && !(await getSnapshotFreshness(supabase, q.project, q.manufacturingSnapshotId)).current) return fail("offer", L.offerOutdated);
    // Asked now: a sent offer cannot be taken back.
    const blocked = await publishBlocker(supabase, projectId);
    if (blocked) return fail("design", blocked);
  }

  if (unsent) {
    let updatedAt = q.updatedAt;
    if (q.status === "draft") {
      const ready = await readyDraft(supabase, q, total);
      if (!ready.ok) return fail("save", ready.error);
      updatedAt = ready.updatedAt;
    }
    const sent = await changeQuotationStatus(q.id, updatedAt, "sent");
    if (!sent.ok) return fail("send", sent.error);
  }
  if (!q.sharedWithClient) {
    const shared = await setQuotationShared(q.id, true);
    if (!shared.ok) return fail("send", shared.error);
  }
  if (!published) {
    const review = await publishDesignReview({ projectId, quotationId: q.id });
    if (!review.ok) return fail("design", review.error);
  }

  const token = generateInvitationToken();
  const link = await untyped(supabase)
    .from("project_links")
    .insert({ project_id: projectId, token_hash: hashInvitationToken(token), expires_at: linkExpiry() })
    .select("id")
    .single();
  if (link.error) return fail("link", isNotMigrated(link.error.code) ? L.notMigrated : dbMessageSq(link.error.message, L.failed));
  refresh(projectId);
  return { ok: true, path: linkPath(token), linkId: (link.data as { id: string }).id };
}

const sentSchema = z.object({ projectId: uuidSchema, linkId: uuidSchema, channel: z.enum(SEND_CHANNELS) });

/** Records that the app was opened, not that the message arrived. */
export async function markLinkSent(input: unknown): Promise<{ ok: boolean }> {
  const parsed = sentSchema.safeParse(input);
  if (!parsed.success || !(await isAdmin())) return { ok: false };
  const { error } = await untyped(await createClient()).from("project_links").update({ sent_channel: parsed.data.channel }).eq("id", parsed.data.linkId).eq("project_id", parsed.data.projectId);
  if (!error) refresh(parsed.data.projectId);
  return { ok: !error };
}

/** Ends every link of the project: "Dërgo prapë" leaves the earlier ones alive. */
export async function revokeLinks(projectId: string): Promise<{ ok: true } | Failure> {
  if (!(await isAdmin()) || !uuidSchema.safeParse(projectId).success) return { ok: false, error: L.adminAction };
  const { error } = await untyped(await createClient()).from("project_links").update({ revoked_at: new Date().toISOString() }).eq("project_id", projectId).is("revoked_at", null);
  if (error) return fail("link", dbMessageSq(error.message, L.failed));
  refresh(projectId);
  return { ok: true };
}

/** Fills a missing number on the customer; an existing one is changed on the customer's page. */
export async function saveCustomerPhone(projectId: string, phone: string): Promise<{ ok: true } | Failure> {
  const value = phone.trim();
  if (!(await isAdmin())) return { ok: false, error: L.adminAction };
  if (value.length < 3 || value.length > 50 || !/\d{3}/.test(value.replace(/[\s/-]/g, ""))) return { ok: false, error: L.phoneInvalid };
  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project) return { ok: false, error: L.phoneInvalid };
  const { error } = await supabase.from("customers").update({ phone: value }).eq("id", project.customer.id);
  if (error) return { ok: false, error: L.phoneInvalid };
  refresh(projectId);
  return { ok: true };
}
