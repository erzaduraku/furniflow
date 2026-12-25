"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { getSnapshotFreshness } from "@/features/manufacturing/queries/freshness";
import { getProject } from "@/features/projects/queries/project-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import type { Json } from "@/types/database";

import { loadManufacturingInput, type ManufacturingSnapshot } from "@/features/manufacturing/queries/manufacturing-queries";

import { isAutoPricing } from "../auto-pricing";
import { MANUAL_LABELS } from "../labels";
import { hasManualTotal, includedItems, includedLines, totalItem } from "../manual";
import { buildQuotationPayload, lineToItem } from "../payload";
import { generateQuotationLines, type PricingIssue } from "../pricing/engine";
import {
  defaultPricingConfig,
  getQuotation,
  getWorkshopSettings,
  listCatalogPrices,
  type QuotationDetails,
} from "../queries/quotation-queries";
import { pricingConfigSchema, quotationDraftSchema, type QuotationDraft, type QuotationItemInput } from "../schemas";
import { canTransitionQuotation, QUOTATION_STATUSES, RELEASE_STATUSES, type QuotationStatus } from "../status";

export type QuotationActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NOT_ALLOWED = "Only administrators can manage quotations.";
const NOT_FOUND = "This quotation no longer exists.";
const CONFLICT = "The quotation was changed by someone else. Reload the page to see the latest version.";

/** Quotations hold prices and internal costs: admins only (RLS enforces the same). */
async function requireAdmin() {
  const user = await getCurrentUser();
  return user?.isActive && user.roles.includes("admin") ? user : null;
}

function toError(error: PostgrestError): string {
  switch (error.code) {
    case "40001":
      return CONFLICT;
    case "42501":
      return NOT_ALLOWED;
    case "P0002":
      return NOT_FOUND;
    case "22000":
      return "The totals could not be verified. Reload the page and try again.";
    case "23514":
    case "23503":
      return error.message.length < 200 ? error.message : "Some values are not valid.";
    default:
      return "The quotation could not be saved. Please try again.";
  }
}

const today = () => new Date().toISOString().slice(0, 10);
function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function revalidate(id?: string) {
  revalidatePath("/quotations");
  if (id) revalidatePath(`/quotations/${id}`);
}

const toDraft = (q: QuotationDetails, items: QuotationItemInput[], overrides: Partial<QuotationDraft> = {}): QuotationDraft => ({
  items,
  discountType: q.discountType,
  discountValue: q.discountValue,
  taxRate: q.taxRate,
  validUntil: q.validUntil,
  notes: q.notes,
  terms: q.terms,
  internalNotes: q.internal.internalNotes,
  pricing: q.internal.pricing ?? { currency: q.currency, marginPct: null, laborHourlyRate: null, laborMinutesPerPart: null, laborMinutesPerCabinet: null, includeInstallation: false, installationPerCabinet: null, installationPerCountertop: null, includeTransport: false, transportCost: null, extras: [] },
  ...overrides,
});

const copyItems = (q: QuotationDetails): QuotationItemInput[] =>
  q.items.map((i) => ({
    id: crypto.randomUUID(),
    description: i.description,
    category: i.category,
    quantity: i.quantity,
    unit: i.unit,
    unitPrice: i.unitPrice,
    unitCost: i.unitCost,
    sourceReference: i.sourceReference,
    costSource: i.costSource,
  }));

/** "Çka përfshihet" from a manufacturing snapshot and the cabinets it was made from, without prices. */
async function includedFrom(supabase: Awaited<ReturnType<typeof createClient>>, project: Parameters<typeof loadManufacturingInput>[1], snapshot: ManufacturingSnapshot) {
  const { input } = await loadManufacturingInput(supabase, project, snapshot.result.settings);
  return includedItems(includedLines(snapshot.result, input), () => crypto.randomUUID());
}

// ------------------------------------------------------------------------------------------------------ create

/**
 * New draft for a project. With `fromManufacturing`, items are generated from the latest manufacturing snapshot, which
 * must be current and free of blocking errors; otherwise the draft starts empty (manual items only).
 */
export async function createQuotation(projectId: string, fromManufacturing: boolean): Promise<QuotationActionResult<{ id: string; issues: PricingIssue[] }>> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(projectId).success) return { ok: false, error: "Unknown project." };
  const supabase = await createClient();
  const project = await getProject(supabase, projectId);
  if (!project) return { ok: false, error: "Unknown project." };
  if (project.deleted_at) return { ok: false, error: "The project is archived." };

  const settings = await getWorkshopSettings(supabase);
  if (!settings) return { ok: false, error: "Workshop pricing settings are missing." };
  const pricing = defaultPricingConfig(settings);
  const auto = await isAutoPricing(supabase);

  let items: QuotationItemInput[] = [];
  let issues: PricingIssue[] = [];
  let snapshotId: string | null = null;
  let projectVersion: number | null = null;
  if (fromManufacturing) {
    const freshness = await getSnapshotFreshness(supabase, project);
    if (!freshness.usable || !freshness.snapshot) return { ok: false, error: freshness.reason ?? "Manufacturing data is not available." };
    if (auto) {
      const generated = generateQuotationLines(freshness.snapshot.result, await listCatalogPrices(supabase), pricing);
      items = generated.lines.map((line) => lineToItem(line, crypto.randomUUID()));
      issues = generated.issues;
    } else items = await includedFrom(supabase, project, freshness.snapshot);
    snapshotId = freshness.snapshot.id;
    projectVersion = freshness.snapshot.projectVersion;
  }

  // The typed total is empty until the admin enters it; it is final, so no tax is added on top.
  if (!auto) items = [totalItem(null, crypto.randomUUID()), ...items];

  const draft = quotationDraftSchema.parse({
    items,
    discountType: "none",
    discountValue: "0",
    taxRate: auto ? settings.defaultTaxRate : null,
    validUntil: addDays(today(), settings.quotationValidityDays),
    notes: null,
    terms: settings.quotationTerms,
    internalNotes: null,
    pricing,
  });
  const payload = buildQuotationPayload(draft, { manufacturingSnapshotId: snapshotId, sourceProjectVersion: projectVersion });
  const { data, error } = await supabase.rpc("create_quotation", {
    p_project_id: project.id,
    p_header: payload.header,
    p_items: payload.items,
    p_internal: payload.internal,
  });
  if (error) return { ok: false, error: toError(error) };
  revalidate();
  return { ok: true, id: data, issues };
}

// ------------------------------------------------------------------------------------------------------ edit

export async function saveQuotationDraft(id: string, expectedUpdatedAt: string, input: unknown, manufacturingSnapshotId?: string | null): Promise<QuotationActionResult<{ updatedAt: string }>> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  const parsed = quotationDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please correct the quotation." };
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) return { ok: false, error: NOT_FOUND };
  if (q.status !== "draft") return { ok: false, error: "Only drafts can be edited. Create a new version instead." };

  // A changed manufacturing source must be the project's current, usable snapshot.
  let snapshotId = q.manufacturingSnapshotId;
  let projectVersion = q.sourceProjectVersion;
  if (manufacturingSnapshotId !== undefined && manufacturingSnapshotId !== q.manufacturingSnapshotId) {
    if (manufacturingSnapshotId === null) snapshotId = null;
    else {
      const freshness = await getSnapshotFreshness(supabase, q.project, manufacturingSnapshotId);
      if (!freshness.usable || !freshness.snapshot) return { ok: false, error: freshness.reason ?? "Manufacturing data is not available." };
      snapshotId = freshness.snapshot.id;
      projectVersion = freshness.snapshot.projectVersion;
    }
  }

  const payload = buildQuotationPayload(parsed.data, { manufacturingSnapshotId: snapshotId, sourceProjectVersion: projectVersion });
  if (payload.totals.errors.length) return { ok: false, error: payload.totals.errors[0] };
  const { data, error } = await supabase.rpc("save_quotation_draft", {
    p_quotation_id: q.id,
    p_expected_updated_at: expectedUpdatedAt,
    p_header: payload.header,
    p_items: payload.items,
    p_internal: payload.internal,
  });
  if (error) return { ok: false, error: toError(error) };
  revalidate(q.id);
  return { ok: true, updatedAt: data };
}

/** Lines generated from the project's current manufacturing data with the given pricing (nothing is saved). */
export async function previewGeneratedLines(id: string, pricingInput: unknown): Promise<QuotationActionResult<{ items: QuotationItemInput[]; issues: PricingIssue[]; snapshotId: string }>> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  const pricing = pricingConfigSchema.safeParse(pricingInput);
  if (!pricing.success) return { ok: false, error: pricing.error.issues[0]?.message ?? "Please correct the pricing settings." };
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) return { ok: false, error: NOT_FOUND };
  const freshness = await getSnapshotFreshness(supabase, q.project);
  if (!freshness.usable || !freshness.snapshot) return { ok: false, error: freshness.reason ?? "Manufacturing data is not available." };
  const generated = generateQuotationLines(freshness.snapshot.result, await listCatalogPrices(supabase), pricing.data);
  return { ok: true, items: generated.lines.map((line) => lineToItem(line, crypto.randomUUID())), issues: generated.issues, snapshotId: freshness.snapshot.id };
}

/** Manual pricing: the included lines of the project's current manufacturing data (nothing is saved). */
export async function previewIncludedLines(id: string): Promise<QuotationActionResult<{ items: QuotationItemInput[]; snapshotId: string }>> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) return { ok: false, error: NOT_FOUND };
  const freshness = await getSnapshotFreshness(supabase, q.project);
  if (!freshness.usable || !freshness.snapshot) return { ok: false, error: freshness.reason ?? "Manufacturing data is not available." };
  return { ok: true, items: await includedFrom(supabase, q.project, freshness.snapshot), snapshotId: freshness.snapshot.id };
}

// ------------------------------------------------------------------------------------------------------ status

export async function changeQuotationStatus(id: string, expectedUpdatedAt: string, to: string): Promise<QuotationActionResult> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  const status = QUOTATION_STATUSES.find((s) => s === to);
  if (!status) return { ok: false, error: "Unknown status." };
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) return { ok: false, error: NOT_FOUND };
  if (!canTransitionQuotation(q.status, status)) return { ok: false, error: "This status change is not allowed." };

  if (RELEASE_STATUSES.includes(status) && q.status !== status) {
    if (!(await isAutoPricing(supabase))) {
      if (!q.pricingComplete || !hasManualTotal(q.items)) return { ok: false, error: MANUAL_LABELS.totalRequired };
    } else if (!q.pricingComplete || q.items.length === 0) return { ok: false, error: "Every item needs a price before the quotation can be released." };
    if (!q.validUntil || q.validUntil < today()) return { ok: false, error: "Set a validity date in the future first." };
    if (q.manufacturingSnapshotId) {
      const freshness = await getSnapshotFreshness(supabase, q.project, q.manufacturingSnapshotId);
      if (!freshness.usable) return { ok: false, error: `Manufacturing data is outdated: ${freshness.reason} Recalculate the items first.` };
    }
  }

  const { data, error } = await supabase
    .from("quotations")
    .update({ status })
    .eq("id", q.id)
    .eq("updated_at", expectedUpdatedAt)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: toError(error) };
  if (!data) return { ok: false, error: CONFLICT };
  revalidate(q.id);
  return { ok: true };
}

export async function setQuotationShared(id: string, shared: boolean): Promise<QuotationActionResult> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: NOT_FOUND };
  const supabase = await createClient();
  const { error } = await supabase.from("quotations").update({ shared_with_client: shared }).eq("id", id);
  if (error) return { ok: false, error: error.code === "23514" ? "Only sent or decided quotations can be shared with the client." : toError(error) };
  revalidate(id);
  return { ok: true };
}

export async function setQuotationArchived(id: string, archived: boolean): Promise<QuotationActionResult> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  if (!uuidSchema.safeParse(id).success) return { ok: false, error: NOT_FOUND };
  const supabase = await createClient();
  const { error } = await supabase.from("quotations").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { ok: false, error: toError(error) };
  revalidate(id);
  return { ok: true };
}

// ------------------------------------------------------------------------------------------------------ versions

/**
 * New draft version of a sent/decided quotation (same number, next version). The previous version and its prices stay
 * unchanged; the database marks it superseded.
 */
export async function createQuotationRevision(id: string, reason: string): Promise<QuotationActionResult<{ id: string }>> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) return { ok: false, error: NOT_FOUND };
  if (q.supersededAt) return { ok: false, error: "A newer version already exists." };
  if (q.status === "draft") return { ok: false, error: "Drafts are edited directly." };
  if (q.project.deleted_at) return { ok: false, error: "The project is archived." };

  const validUntil = q.validUntil && q.validUntil >= today() ? q.validUntil : null;
  const draft = quotationDraftSchema.parse(toDraft(q, copyItems(q), { validUntil }));
  const payload = buildQuotationPayload(draft, {
    manufacturingSnapshotId: q.manufacturingSnapshotId,
    sourceProjectVersion: q.sourceProjectVersion,
    changeSummary: { kind: "revision", reason: reason.trim().slice(0, 500) || null, from_version: q.versionNumber, from_status: q.status } as Record<string, Json>,
  });
  const { data, error } = await supabase.rpc("create_quotation", {
    p_project_id: q.project.id,
    p_header: payload.header,
    p_items: payload.items,
    p_internal: payload.internal,
    p_previous_version_id: q.id,
  });
  if (error) return { ok: false, error: toError(error) };
  revalidate(q.id);
  return { ok: true, id: data };
}

/** Independent copy with a new quotation number (version 1, draft). */
export async function duplicateQuotation(id: string): Promise<QuotationActionResult<{ id: string }>> {
  if (!(await requireAdmin())) return { ok: false, error: NOT_ALLOWED };
  const supabase = await createClient();
  const q = await getQuotation(supabase, id);
  if (!q) return { ok: false, error: NOT_FOUND };
  if (q.project.deleted_at) return { ok: false, error: "The project is archived." };

  const validUntil = q.validUntil && q.validUntil >= today() ? q.validUntil : null;
  const draft = quotationDraftSchema.parse(toDraft(q, copyItems(q), { validUntil }));
  const payload = buildQuotationPayload(draft, {
    manufacturingSnapshotId: q.manufacturingSnapshotId,
    sourceProjectVersion: q.sourceProjectVersion,
    changeSummary: { kind: "duplicate", from: `${q.quotationNumber} v${q.versionNumber}` },
  });
  const { data, error } = await supabase.rpc("create_quotation", {
    p_project_id: q.project.id,
    p_header: payload.header,
    p_items: payload.items,
    p_internal: payload.internal,
  });
  if (error) return { ok: false, error: toError(error) };
  revalidate();
  return { ok: true, id: data };
}

export type { QuotationStatus };
