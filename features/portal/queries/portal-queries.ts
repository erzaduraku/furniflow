import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isManualQuotation, isTotalItem } from "@/features/quotations/manual";
import { CLIENT_VISIBLE_STATUSES, type QuotationStatus, type QuotationUnit } from "@/features/quotations/status";
import { uuidSchema } from "@/lib/validation/common";
import type { Database, Tables } from "@/types/database";

import type { PortalAppointment } from "../appointments";
import type { TimelineRow } from "../types";

type ChangeRequestRow = Tables<"change_requests">;
type DesignApprovalRow = Tables<"design_approvals">;
type NotificationRow = Tables<"notifications">;
import { parseDesignSnapshot, type PublishedDesign } from "../snapshot";
import { OPEN_CHANGE_REQUEST_STATUSES } from "../status";

type Client = SupabaseClient<Database>;

// Client-portal reads. Every query runs with the client's own session: RLS limits the rows to projects explicitly
// shared with the client, published design versions and quotations shared after sending. Only customer-facing columns
// are selected (never internal notes, costs or manufacturing data).

const PROJECT_COLUMNS = "id, code, name, project_type, status, description, site_address, created_at, updated_at";
const QUOTATION_COLUMNS =
  "id, project_id, quotation_number, version_number, status, currency, subtotal, discount_type, discount_value, discount, tax_rate, tax_amount, total_amount, valid_until, notes, terms, sent_at, accepted_at, rejected_at, superseded_at, created_at";

export type ClientProject = {
  id: string;
  code: string;
  name: string;
  project_type: string;
  status: string;
  description: string | null;
  site_address: string | null;
  created_at: string;
  updated_at: string;
};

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
  validUntil: q.valid_until,
  supersededAt: q.superseded_at,
  sentAt: q.sent_at,
});

const REVIEW_COLUMNS = "id, project_id, review_number, project_version_id, quotation_id, status, message, published_at, decided_at";

// ---------------------------------------------------------------------------------------------------- dashboard

export type DashboardProject = ClientProject & {
  latestReview: ReviewSummary | null;
  /** Published plan of the latest version (first room drawn as the thumbnail). */
  design: PublishedDesign | null;
  quotation: ClientQuotationSummary | null;
  openChangeRequests: number;
};

export type ClientDashboard = {
  projects: DashboardProject[];
  pendingApprovals: { project: ClientProject; review: ReviewSummary }[];
  openQuotations: { project: ClientProject; quotation: ClientQuotationSummary }[];
  updates: NotificationRow[];
};

export async function getClientDashboard(supabase: Client): Promise<ClientDashboard> {
  const db = supabase;
  const projectsResult = await supabase.from("projects").select(PROJECT_COLUMNS).is("deleted_at", null).order("updated_at", { ascending: false });
  if (projectsResult.error) throw new Error("Failed to load projects", { cause: projectsResult.error });
  const projects = projectsResult.data as ClientProject[];
  const ids = projects.map((p) => p.id);
  if (ids.length === 0) return { projects: [], pendingApprovals: [], openQuotations: [], updates: [] };

  const [reviews, quotations, requests, updates] = await Promise.all([
    db.from("design_reviews").select(REVIEW_COLUMNS).in("project_id", ids).order("review_number", { ascending: false }),
    supabase.from("quotations").select(QUOTATION_COLUMNS).in("project_id", ids).in("status", [...CLIENT_VISIBLE_STATUSES]).order("created_at", { ascending: false }),
    db.from("change_requests").select("project_id, status").in("project_id", ids).in("status", [...OPEN_CHANGE_REQUEST_STATUSES]),
    db.from("notifications").select("*").order("created_at", { ascending: false }).limit(8),
  ]);
  const failed = reviews.error ?? quotations.error ?? requests.error ?? updates.error;
  if (failed) throw new Error("Failed to load the dashboard", { cause: failed });

  const latestByProject = new Map<string, ReviewSummary>();
  for (const r of reviews.data ?? []) if (!latestByProject.has(r.project_id)) latestByProject.set(r.project_id, toReview(r));
  const quotationByProject = new Map<string, ClientQuotationSummary>();
  for (const q of (quotations.data ?? []) as QuotationRow[]) if (!q.superseded_at && !quotationByProject.has(q.project_id)) quotationByProject.set(q.project_id, toQuotationSummary(q));
  const openRequests = new Map<string, number>();
  for (const r of requests.data ?? []) openRequests.set(r.project_id, (openRequests.get(r.project_id) ?? 0) + 1);

  // Snapshots only for the latest version of each project (thumbnails).
  const latestIds = [...latestByProject.values()].map((r) => r.id);
  const snapshots = latestIds.length
    ? await db.from("design_reviews").select("id, design_snapshot, published_at").in("id", latestIds)
    : { data: [], error: null };
  if (snapshots.error) throw new Error("Failed to load designs", { cause: snapshots.error });
  const designById = new Map((snapshots.data ?? []).map((s) => [s.id, parseDesignSnapshot(s.design_snapshot, s.published_at)]));

  const rows: DashboardProject[] = projects.map((p) => {
    const latestReview = latestByProject.get(p.id) ?? null;
    return {
      ...p,
      latestReview,
      design: latestReview ? (designById.get(latestReview.id) ?? null) : null,
      quotation: quotationByProject.get(p.id) ?? null,
      openChangeRequests: openRequests.get(p.id) ?? 0,
    };
  });

  return {
    projects: rows,
    pendingApprovals: rows.filter((p) => p.latestReview?.status === "awaiting_approval").map((p) => ({ project: p, review: p.latestReview! })),
    openQuotations: rows
      .filter((p) => p.quotation && (p.quotation.status === "sent" || p.quotation.status === "viewed"))
      .map((p) => ({ project: p, quotation: p.quotation! })),
    updates: updates.data ?? [],
  };
}

// ---------------------------------------------------------------------------------------------------- project details

export type ClientChangeRequest = Omit<ChangeRequestRow, "responded_by" | "created_by"> & { mine: boolean; imageUrl: string | null };

export type ClientProjectDetails = {
  project: ClientProject;
  reviews: ReviewSummary[];
  /** The version the client is looking at (latest, or `?version=` when given) with its parsed design. */
  current: { review: ReviewSummary; design: PublishedDesign | null; projectVersion: number | null } | null;
  approvals: Pick<DesignApprovalRow, "id" | "design_review_id" | "quotation_id" | "decision" | "comment" | "created_at">[];
  quotations: ClientQuotationSummary[];
  changeRequests: ClientChangeRequest[];
  timeline: TimelineRow[];
};

export async function getClientProjectDetails(supabase: Client, userId: string, projectId: string, reviewNumber?: number): Promise<ClientProjectDetails | null> {
  if (!uuidSchema.safeParse(projectId).success) return null;
  const db = supabase;
  const { data: project, error } = await supabase.from("projects").select(PROJECT_COLUMNS).eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (error) throw new Error("Failed to load the project", { cause: error });
  if (!project) return null;

  const [reviews, approvals, quotations, requests, timeline] = await Promise.all([
    db.from("design_reviews").select(REVIEW_COLUMNS).eq("project_id", projectId).order("review_number", { ascending: false }),
    db.from("design_approvals").select("id, design_review_id, quotation_id, decision, comment, created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("quotations").select(QUOTATION_COLUMNS).eq("project_id", projectId).in("status", [...CLIENT_VISIBLE_STATUSES]).order("created_at", { ascending: false }),
    db.from("change_requests").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    db.rpc("project_timeline", { p_project_id: projectId }),
  ]);
  const failed = reviews.error ?? approvals.error ?? quotations.error ?? requests.error ?? timeline.error;
  if (failed) throw new Error("Failed to load project details", { cause: failed });

  const reviewList = (reviews.data ?? []).map(toReview);
  const chosen = (reviewNumber ? reviewList.find((r) => r.reviewNumber === reviewNumber) : undefined) ?? reviewList[0];
  let current: ClientProjectDetails["current"] = null;
  if (chosen) {
    const [snap, version] = await Promise.all([
      db.from("design_reviews").select("design_snapshot, published_at").eq("id", chosen.id).maybeSingle(),
      supabase.from("project_versions").select("version_number").eq("id", chosen.projectVersionId).maybeSingle(),
    ]);
    if (snap.error) throw new Error("Failed to load the design", { cause: snap.error });
    current = {
      review: chosen,
      design: snap.data ? parseDesignSnapshot(snap.data.design_snapshot, snap.data.published_at) : null,
      projectVersion: version.data?.version_number ?? null,
    };
  }

  const requestRows = requests.data ?? [];
  const imageUrls = await signImages(supabase, requestRows.map((r) => r.reference_image_path));

  return {
    project: project as ClientProject,
    reviews: reviewList,
    current,
    approvals: approvals.data ?? [],
    quotations: ((quotations.data ?? []) as QuotationRow[]).map(toQuotationSummary),
    changeRequests: requestRows.map((row) => {
      const { responded_by, created_by, ...r } = row;
      void responded_by;
      return {
        ...r,
        mine: created_by === userId,
        imageUrl: r.reference_image_path ? (imageUrls.get(r.reference_image_path) ?? null) : null,
      };
    }),
    timeline: timeline.data ?? [],
  };
}

/** Only what the 3D viewer needs: the project name and one published version's design (latest when not given). */
export async function getPublishedDesign(supabase: Client, projectId: string, reviewNumber?: number) {
  if (!uuidSchema.safeParse(projectId).success) return null;
  const db = supabase;
  let query = db.from("design_reviews").select("review_number, design_snapshot, published_at").eq("project_id", projectId);
  if (reviewNumber) query = query.eq("review_number", reviewNumber);
  const [review, project] = await Promise.all([
    query.order("review_number", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("projects").select("id, name").eq("id", projectId).is("deleted_at", null).maybeSingle(),
  ]);
  const failed = review.error ?? project.error;
  if (failed) throw new Error("Failed to load the design", { cause: failed });
  if (!review.data || !project.data) return null;
  return { project: project.data, reviewNumber: review.data.review_number, design: parseDesignSnapshot(review.data.design_snapshot, review.data.published_at) };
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
