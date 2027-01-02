import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Tables } from "@/types/database";

import { parseDesignSnapshot, type PublishedDesign } from "../snapshot";
import type { DesignStateRow } from "../types";

type ChangeRequestRow = Tables<"change_requests">;
type DesignApprovalRow = Tables<"design_approvals">;
type QuotationClientResponseRow = Tables<"quotation_client_responses">;
import { invitationStatus, type InvitationStatus } from "../invitations";
import { STAFF_PORTAL } from "../labels";
import { OPEN_CHANGE_REQUEST_STATUSES } from "../status";
import { signImages } from "./portal-queries";

type Client = SupabaseClient<Database>;

// Staff view of a project's client activity. RLS applies: employees see their projects; client names, invitations and
// quotation data are visible to admins only.

export type ClientShare = {
  id: string;
  clientId: string;
  name: string | null;
  email: string | null;
  createdAt: string;
  expiresAt: string | null;
};

export type InvitationListItem = { id: string; email: string; status: InvitationStatus; expiresAt: string; createdAt: string; acceptedAt: string | null; revokedAt: string | null };

export type StaffReview = {
  id: string;
  reviewNumber: number;
  projectVersionId: string;
  projectVersion: number | null;
  quotationId: string | null;
  status: string;
  message: string | null;
  publishedAt: string;
  designHash: string;
  /** The frozen copy the client sees. */
  design: PublishedDesign | null;
};

export type ClientPortalOverview = {
  shares: ClientShare[];
  invitations: InvitationListItem[];
  reviews: StaffReview[];
  approvals: DesignApprovalRow[];
  changeRequests: (ChangeRequestRow & { imageUrl: string | null })[];
  designState: DesignStateRow | null;
  shareableQuotations: { id: string; label: string; status: string }[];
  quotationResponses: (QuotationClientResponseRow & { quotationLabel: string })[];
};

export async function getClientPortalOverview(supabase: Client, projectId: string, isAdmin: boolean): Promise<ClientPortalOverview> {
  const db = supabase;
  const [shares, invitations, reviews, approvals, requests, state, versions] = await Promise.all([
    supabase
      .from("client_shares")
      .select("id, client_id, created_at, expires_at, client:profiles!client_shares_client_id_fkey(email, full_name)")
      .eq("project_id", projectId)
      .is("revoked_at", null)
      .order("created_at"),
    isAdmin ? db.from("project_invitations").select("*").eq("project_id", projectId).order("created_at", { ascending: false }) : null,
    db.from("design_reviews").select("id, review_number, project_version_id, quotation_id, status, message, published_at, design_hash, design_snapshot").eq("project_id", projectId).order("review_number", { ascending: false }),
    db.from("design_approvals").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    db.from("change_requests").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    db.rpc("project_design_state", { p_project_id: projectId }),
    supabase.from("project_versions").select("id, version_number").eq("project_id", projectId),
  ]);
  const failed = shares.error ?? invitations?.error ?? reviews.error ?? approvals.error ?? requests.error ?? state.error ?? versions.error;
  if (failed) throw new Error("Failed to load client activity", { cause: failed });

  let shareableQuotations: ClientPortalOverview["shareableQuotations"] = [];
  let quotationResponses: ClientPortalOverview["quotationResponses"] = [];
  if (isAdmin) {
    const [quotations, responses] = await Promise.all([
      supabase.from("quotations").select("id, quotation_number, version_number, status, shared_with_client, superseded_at, archived_at").eq("project_id", projectId).order("created_at", { ascending: false }),
      db.from("quotation_client_responses").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    ]);
    if (quotations.error ?? responses.error) throw new Error("Failed to load quotations", { cause: quotations.error ?? responses.error });
    const labels = new Map((quotations.data ?? []).map((q) => [q.id, `${q.quotation_number} v${q.version_number}`]));
    shareableQuotations = (quotations.data ?? [])
      .filter((q) => q.shared_with_client && !q.superseded_at && !q.archived_at && ["sent", "viewed", "accepted"].includes(q.status))
      .map((q) => ({ id: q.id, label: `${q.quotation_number} v${q.version_number}`, status: q.status }));
    quotationResponses = (responses.data ?? []).map((r) => ({ ...r, quotationLabel: labels.get(r.quotation_id) ?? STAFF_PORTAL.quotation }));
  }

  const versionNumber = new Map((versions.data ?? []).map((v) => [v.id, v.version_number]));
  const requestRows = requests.data ?? [];
  const images = await signImages(supabase, requestRows.map((r) => r.reference_image_path));

  return {
    shares: (shares.data ?? []).map((s) => ({
      id: s.id,
      clientId: s.client_id,
      name: s.client?.full_name ?? null,
      email: s.client?.email ?? null,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
    })),
    invitations: (invitations?.data ?? []).map((i) => ({
      id: i.id,
      email: i.email,
      status: invitationStatus(i),
      expiresAt: i.expires_at,
      createdAt: i.created_at,
      acceptedAt: i.accepted_at,
      revokedAt: i.revoked_at,
    })),
    reviews: (reviews.data ?? []).map((r) => ({
      id: r.id,
      reviewNumber: r.review_number,
      projectVersionId: r.project_version_id,
      projectVersion: versionNumber.get(r.project_version_id) ?? null,
      quotationId: r.quotation_id,
      status: r.status,
      message: r.message,
      publishedAt: r.published_at,
      designHash: r.design_hash,
      design: parseDesignSnapshot(r.design_snapshot, r.published_at),
    })),
    approvals: approvals.data ?? [],
    changeRequests: requestRows.map((r) => ({ ...r, imageUrl: r.reference_image_path ? (images.get(r.reference_image_path) ?? null) : null })),
    designState: state.data?.[0] ?? null,
    shareableQuotations,
    quotationResponses,
  };
}

// ---------------------------------------------------------------------------------------------------- dashboard

export type ClientActivitySummary = {
  awaitingApproval: { projectId: string; projectName: string; reviewNumber: number; publishedAt: string }[];
  newChangeRequests: { id: string; projectId: string; projectName: string; title: string; createdAt: string }[];
  unresolvedChangeRequests: number;
  approvedDesigns: number;
  /** Approved, but the live design has changed since: a new version must be published and approved. */
  needsNewApproval: { projectId: string; projectName: string }[];
  /** Admins only (quotations are admin data). */
  expiredQuotations: { id: string; label: string; projectName: string; validUntil: string | null }[];
};

export async function getClientActivitySummary(supabase: Client, isAdmin: boolean, today: string): Promise<ClientActivitySummary> {
  const db = supabase;
  const [reviews, requests, projects] = await Promise.all([
    db.from("design_reviews").select("project_id, review_number, status, published_at").order("review_number", { ascending: false }).limit(500),
    db.from("change_requests").select("id, project_id, title, status, created_at").in("status", [...OPEN_CHANGE_REQUEST_STATUSES]).order("created_at", { ascending: false }).limit(200),
    supabase.from("projects").select("id, name").is("deleted_at", null),
  ]);
  const failed = reviews.error ?? requests.error ?? projects.error;
  if (failed) throw new Error("Failed to load client activity", { cause: failed });
  const projectName = new Map((projects.data ?? []).map((p) => [p.id, p.name]));

  const latest = new Map<string, { project_id: string; review_number: number; status: string; published_at: string }>();
  for (const r of reviews.data ?? []) if (!latest.has(r.project_id)) latest.set(r.project_id, r);
  const latestList = [...latest.values()].filter((r) => projectName.has(r.project_id));
  const approved = latestList.filter((r) => r.status === "approved");

  // Bounded: one state check per approved project (workshop-sized data).
  const states = await Promise.all(approved.slice(0, 50).map((r) => db.rpc("project_design_state", { p_project_id: r.project_id })));
  const needsNewApproval = approved
    .slice(0, 50)
    .filter((_, i) => states[i].data?.[0]?.design_changed)
    .map((r) => ({ projectId: r.project_id, projectName: projectName.get(r.project_id) ?? STAFF_PORTAL.project }));

  let expiredQuotations: ClientActivitySummary["expiredQuotations"] = [];
  if (isAdmin) {
    const { data, error } = await supabase
      .from("quotations")
      .select("id, quotation_number, version_number, status, valid_until, project_id")
      .is("archived_at", null)
      .is("superseded_at", null)
      .or(`status.eq.expired,and(status.in.(sent,viewed),valid_until.lt.${today})`)
      .limit(50);
    if (error) throw new Error("Failed to load quotations", { cause: error });
    expiredQuotations = (data ?? []).map((q) => ({
      id: q.id,
      label: `${q.quotation_number} v${q.version_number}`,
      projectName: projectName.get(q.project_id) ?? STAFF_PORTAL.project,
      validUntil: q.valid_until,
    }));
  }

  const open = (requests.data ?? []).filter((r) => projectName.has(r.project_id));
  return {
    awaitingApproval: latestList
      .filter((r) => r.status === "awaiting_approval")
      .map((r) => ({ projectId: r.project_id, projectName: projectName.get(r.project_id) ?? STAFF_PORTAL.project, reviewNumber: r.review_number, publishedAt: r.published_at })),
    newChangeRequests: open
      .filter((r) => r.status === "submitted")
      .map((r) => ({ id: r.id, projectId: r.project_id, projectName: projectName.get(r.project_id) ?? STAFF_PORTAL.project, title: r.title, createdAt: r.created_at })),
    unresolvedChangeRequests: open.length,
    approvedDesigns: approved.length - needsNewApproval.length,
    needsNewApproval,
    expiredQuotations,
  };
}
