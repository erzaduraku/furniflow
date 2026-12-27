import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isManualQuotation, isTotalItem } from "@/features/quotations/manual";
import { CLIENT_VISIBLE_STATUSES, type QuotationStatus, type QuotationUnit } from "@/features/quotations/status";
import { uuidSchema } from "@/lib/validation/common";
import type { Database } from "@/types/database";

import type { PortalAppointment } from "../appointments";
import { parseDesignSnapshot, type PublishedDesign } from "../snapshot";

type Client = SupabaseClient<Database>;

// Client-portal reads. Every query runs with the client's own session: RLS limits the rows to projects explicitly
// shared with the client, published design versions and quotations shared after sending. Only customer-facing columns
// are selected (never internal notes, costs or manufacturing data).

const QUOTATION_COLUMNS =
  "id, project_id, quotation_number, version_number, status, currency, subtotal, discount_type, discount_value, discount, tax_rate, tax_amount, total_amount, valid_until, notes, terms, sent_at, accepted_at, rejected_at, superseded_at, created_at";

export type ReviewSummary = {
  id: string;
  projectId: string;
  reviewNumber: number;
  projectVersionId: string;
  quotationId: string | null;
  status: string;
  message: string | null;
  publishedAt: string;
  decidedAt: string | null;
};

export type ClientQuotationSummary = {
  id: string;
  projectId: string;
  quotationNumber: string;
  versionNumber: number;
  status: QuotationStatus;
  currency: string;
  total: string;
  /** The total includes VAT. */
  taxed: boolean;
  validUntil: string | null;
  supersededAt: string | null;
  sentAt: string | null;
};

type QuotationRow = {
  id: string;
  project_id: string;
  quotation_number: string;
  version_number: number;
  status: string;
  currency: string;
  subtotal: number | string;
  discount_type: string;
  discount_value: number | string;
  discount: number | string;
  tax_rate: number | string | null;
  tax_amount: number | string;
  total_amount: number | string;
  valid_until: string | null;
  notes: string | null;
  terms: string | null;
  sent_at: string | null;
  accepted_at: string | null;
  rejected_at: string | null;
  superseded_at: string | null;
  created_at: string;
};

const toReview = (r: { id: string; project_id: string; review_number: number; project_version_id: string; quotation_id: string | null; status: string; message: string | null; published_at: string; decided_at: string | null }): ReviewSummary => ({
  id: r.id,
  projectId: r.project_id,
  reviewNumber: r.review_number,
  projectVersionId: r.project_version_id,
  quotationId: r.quotation_id,
  status: r.status,
  message: r.message,
  publishedAt: r.published_at,
  decidedAt: r.decided_at,
});

const toQuotationSummary = (q: QuotationRow): ClientQuotationSummary => ({
  id: q.id,
  projectId: q.project_id,
  quotationNumber: q.quotation_number,
  versionNumber: q.version_number,
  status: q.status as QuotationStatus,
  currency: q.currency,
  total: String(q.total_amount),
  taxed: Number(q.tax_rate) > 0,
  validUntil: q.valid_until,
  supersededAt: q.superseded_at,
  sentAt: q.sent_at,
});

const REVIEW_COLUMNS = "id, project_id, review_number, project_version_id, quotation_id, status, message, published_at, decided_at";

// ---------------------------------------------------------------------------------------------------- reads per screen

export async function listReviews(supabase: Client, projectIds: string[]): Promise<ReviewSummary[]> {
  const { data, error } = await supabase.from("design_reviews").select(REVIEW_COLUMNS).in("project_id", projectIds).order("review_number", { ascending: false });
  if (error) throw new Error("Failed to load the design versions", { cause: error });
  return data.map(toReview);
}

export async function listClientQuotations(supabase: Client, projectIds: string[]): Promise<ClientQuotationSummary[]> {
  const { data, error } = await supabase.from("quotations").select(QUOTATION_COLUMNS).in("project_id", projectIds).in("status", [...CLIENT_VISIBLE_STATUSES]).order("created_at", { ascending: false });
  if (error) throw new Error("Failed to load the offers", { cause: error });
  return (data as QuotationRow[]).map(toQuotationSummary);
}

export async function getDesign(supabase: Client, reviewId: string): Promise<PublishedDesign | null> {
  const { data, error } = await supabase.from("design_reviews").select("design_snapshot, published_at").eq("id", reviewId).maybeSingle();
  if (error) throw new Error("Failed to load the design", { cause: error });
  return data ? parseDesignSnapshot(data.design_snapshot, data.published_at) : null;
}

/** Short-lived signed URLs (storage RLS decides access). */
export async function signImages(supabase: Client, paths: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  const out = new Map<string, string>();
  if (unique.length === 0) return out;
  const { data } = await supabase.storage.from("change-request-images").createSignedUrls(unique, 600);
  for (const entry of data ?? []) if (entry.path && entry.signedUrl) out.set(entry.path, entry.signedUrl);
  return out;
}

// ---------------------------------------------------------------------------------------------------- quotation

export type ClientQuotation = {
  id: string;
  projectId: string;
  quotationNumber: string;
  versionNumber: number;
  status: QuotationStatus;
  currency: string;
  subtotal: string;
  discountType: string;
  discountValue: string;
  discount: string;
  taxRate: string | null;
  taxAmount: string;
  total: string;
  validUntil: string | null;
  notes: string | null;
  terms: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  rejectedAt: string | null;
  supersededAt: string | null;
  createdAt: string;
  /** Typed price: only descriptions and the total are shown. */
  manual: boolean;
  items: { id: string; position: number; description: string; quantity: string; unit: QuotationUnit; unitPrice: string | null; totalPrice: string | null }[];
  responses: { id: string; response: string; comment: string | null; created_at: string }[];
  versions: ClientQuotationSummary[];
};

export async function getClientQuotation(supabase: Client, id: string): Promise<ClientQuotation | null> {
  if (!uuidSchema.safeParse(id).success) return null;
  const db = supabase;
  const { data, error } = await supabase.from("quotations").select(QUOTATION_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("Failed to load the quotation", { cause: error });
  if (!data) return null;
  const q = data as QuotationRow;

  const [items, responses, versions] = await Promise.all([
    supabase.from("quotation_items").select("id, position, description, quantity, unit, unit_price, total_price, source_reference").eq("quotation_id", id).order("position"),
    db.from("quotation_client_responses").select("id, response, comment, created_at").eq("quotation_id", id).order("created_at"),
    // Another firm of this client may use the same number.
    supabase.from("quotations").select(QUOTATION_COLUMNS).eq("project_id", q.project_id).eq("quotation_number", q.quotation_number).order("version_number", { ascending: false }),
  ]);
  const failed = items.error ?? responses.error ?? versions.error;
  if (failed) throw new Error("Failed to load the quotation", { cause: failed });

  const str = (v: number | string | null) => (v === null ? null : String(v));
  const rows = (items.data ?? []).map((i) => ({ ...i, sourceReference: i.source_reference }));
  const manual = isManualQuotation(rows);
  return {
    id: q.id,
    projectId: q.project_id,
    quotationNumber: q.quotation_number,
    versionNumber: q.version_number,
    status: q.status as QuotationStatus,
    currency: q.currency,
    subtotal: String(q.subtotal),
    discountType: q.discount_type,
    discountValue: String(q.discount_value),
    discount: String(q.discount),
    taxRate: str(q.tax_rate),
    taxAmount: String(q.tax_amount),
    total: String(q.total_amount),
    validUntil: q.valid_until,
    notes: q.notes,
    terms: q.terms,
    sentAt: q.sent_at,
    acceptedAt: q.accepted_at,
    rejectedAt: q.rejected_at,
    supersededAt: q.superseded_at,
    createdAt: q.created_at,
    manual,
    // The typed total is shown as the total, not as a line of its own.
    items: rows.filter((i) => !manual || !isTotalItem(i)).map((i) => ({
      id: i.id,
      position: i.position,
      description: i.description,
      quantity: String(i.quantity),
      unit: i.unit as QuotationUnit,
      unitPrice: str(i.unit_price),
      totalPrice: str(i.total_price),
    })),
    responses: responses.data ?? [],
    versions: ((versions.data ?? []) as QuotationRow[]).map(toQuotationSummary),
  };
}

/** Appointments of a shared project through the narrow portal function (no notes; no rows without access). */
export async function listPortalAppointments(supabase: Client, projectId: string): Promise<PortalAppointment[]> {
  if (!uuidSchema.safeParse(projectId).success) return [];
  const { data, error } = await supabase.rpc("portal_appointments", { p_project_id: projectId });
  if (error) throw new Error("Failed to load appointments", { cause: error });
  return data.map((row) => ({ id: row.id, kind: row.kind, starts_at: row.starts_at, ends_at: row.ends_at, status: row.status }));
}
