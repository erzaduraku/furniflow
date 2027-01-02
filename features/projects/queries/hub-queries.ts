import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { untyped } from "@/features/hardware/queries";
import { parseDesignSnapshot, type PublishedDesign } from "@/features/portal/snapshot";
import { PRODUCTION_STATUS_LABELS, type ProductionStatus } from "@/features/production/status";
import { dbDetailSq, dbTextSq } from "@/lib/i18n/db-messages";
import { formatMoney } from "@/lib/money/decimal";
import type { Database } from "@/types/database";

import { isKitchenProject, kitchenRoomOf, kitchenShapeOf, roomSize, type HubFacts, type HubRoom } from "../hub";
import { asksForChange, deriveJourney, isUnanswered, latestReviewStatus, newestReview, pendingRequests, type Journey } from "../journey";
import { projectsAwaitingPrice } from "./price-queries";

type Client = SupabaseClient<Database>;

// Reads use the caller's session (RLS): quotations are admin-only, so employees get no quotation facts.

export type HubAppointment = { id: string; kind: string; startsAt: string; endsAt: string; status: string; notes: string | null };

export type ProjectHubData = {
  siteAddress: string | null;
  journey: Journey;
  facts: HubFacts;
  designState: { designChanged: boolean; approvedNumber: number | null } | null;
  /** The latest approved (or else awaiting) review with its parsed design, for the design card. */
  designCard: { number: number; status: string; design: PublishedDesign | null } | null;
  awaitingReview: { number: number; publishedAt: string } | null;
  order: { id: string; status: string; stageLabel: string } | null;
  offer: { status: string; pricingComplete: boolean } | null;
  /** The client's newest open request; `unanswered` means no newer version has replaced what they asked about. */
  clientRequest: { words: string; about: string | null; unanswered: boolean; canReply: boolean } | null;
  /** A version waiting for the client while the order goes on. */
  newerVersionWaiting: number | null;
  appointments: HubAppointment[];
  timeline: { occurredAt: string; title: string; detail: string | null }[];
  hasManufacturingSnapshot: boolean;
  /** Saved 3D photos, with links that expire in an hour. */
  renders: { label: string; url: string }[];
};

/** Empty while the migration is not applied: the documents card then simply has no photos. */
async function loadRenders(supabase: Client, projectId: string): Promise<ProjectHubData["renders"]> {
  const db = untyped(supabase);
  const { data } = await db.from("project_renders").select("path, label").eq("project_id", projectId).order("created_at", { ascending: false }).limit(6);
  const rows = (data ?? []) as { path: string; label: string }[];
  if (!rows.length) return [];
  const signed = await db.storage.from("project-renders").createSignedUrls(rows.map((r) => r.path), 3600);
  return rows.flatMap((r, i) => {
    const url = signed.data?.[i]?.signedUrl;
    return url ? [{ label: r.label, url }] : [];
  });
}

export async function loadProjectHub(supabase: Client, projectId: string, status: string, isAdmin: boolean): Promise<ProjectHubData> {
  const [project, rooms, furniture, quotations, reviews, orders, appointments, timeline, designState, snapshot, requests] = await Promise.all([
    supabase.from("projects").select("site_address, project_type").eq("id", projectId).maybeSingle(),
    supabase
      .from("rooms")
      .select("id, name, room_type, ceiling_height_mm, sort_order, walls(start_x_mm, start_y_mm, end_x_mm, end_y_mm)")
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    supabase.from("furniture_items").select("room_id, category, rotation_deg").eq("project_id", projectId).not("cabinet_type", "like", "%filler"),
    isAdmin
      ? supabase
          .from("quotations")
          .select("id, quotation_number, version_number, status, total_amount, pricing_complete, currency")
          .eq("project_id", projectId)
          .is("superseded_at", null)
          .is("archived_at", null)
          .not("status", "in", "(cancelled,rejected)")
          .order("created_at", { ascending: false })
          .limit(1)
      : null,
    supabase
      .from("design_reviews")
      .select("id, review_number, status, published_at, decided_at")
      .eq("project_id", projectId)
      .order("review_number", { ascending: false })
      .limit(50),
    supabase
      .from("production_orders")
      .select("id, status, created_at, installations(planned_start, status)")
      .eq("project_id", projectId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1),
    supabase
      .from("project_appointments")
      .select("id, kind, starts_at, ends_at, status, notes")
      .eq("project_id", projectId)
      .order("starts_at"),
    supabase.rpc("project_timeline", { p_project_id: projectId }),
    supabase.rpc("project_design_state", { p_project_id: projectId }),
    supabase.from("manufacturing_snapshots").select("id", { count: "exact", head: true }).eq("project_id", projectId),
    supabase
      .from("change_requests")
      .select("title, description, status, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const reviewRows = reviews.data ?? [];
  const latestReview = newestReview(reviewRows);
  const requestRows = requests.data ?? [];
  const reviewStatus = latestReviewStatus(reviewRows, requestRows);
  const approved = reviewRows.find((review) => review.status === "approved") ?? null;
  const awaiting = reviewStatus === "awaiting_approval" ? latestReview : null;
  const order = orders.data?.[0] ?? null;
  const installationList = order?.installations ? (Array.isArray(order.installations) ? order.installations : [order.installations]) : [];
  const installation = installationList.find((item) => item.status !== "cancelled") ?? null;
  const appointmentRows = (appointments.data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
    notes: row.notes,
  }));
  const now = Date.now();
  const measurement =
    appointmentRows.find((row) => row.kind === "measurement" && row.status !== "cancelled" && new Date(row.endsAt).getTime() >= now) ?? null;
  const agreedInstallation = appointmentRows.find((row) => row.kind === "installation" && row.status !== "cancelled") ?? null;

  const furnitureRows = furniture.data ?? [];
  const roomList: HubRoom[] = (rooms.data ?? []).map((room) => ({
    id: room.id,
    name: room.name,
    roomType: room.room_type,
    cabinetCount: furnitureRows.filter((f) => f.room_id === room.id).length,
    ceilingMm: room.ceiling_height_mm,
    ...roomSize(room.walls),
  }));
  const isKitchen = isKitchenProject(project.data?.project_type, roomList[0]?.roomType);
  const kitchen = isKitchen ? (kitchenRoomOf(roomList) ?? roomList[0]) : null;
  const quotation = quotations?.data?.[0] ?? null;

  const journey = deriveJourney({
    status,
    roomCount: roomList.length,
    quotationStatuses: quotation ? [quotation.status] : [],
    latestReviewStatus: reviewStatus,
    productionStatus: order?.status ?? null,
    priceMissing: (await projectsAwaitingPrice(supabase, [projectId])).has(projectId),
  });

  // The design card shows the approved version, else the one waiting for the client.
  const cardReview = approved ?? awaiting;
  let designCard: ProjectHubData["designCard"] = null;
  if (cardReview) {
    const { data } = await supabase.from("design_reviews").select("design_snapshot, published_at").eq("id", cardReview.id).maybeSingle();
    designCard = {
      number: cardReview.review_number,
      status: cardReview.status,
      design: data ? parseDesignSnapshot(data.design_snapshot, data.published_at) : null,
    };
  }

  const pending = pendingRequests(requestRows, latestReview)[0] ?? null;
  const openRequest = pending ?? requestRows.find(isUnanswered) ?? null;
  let clientRequest: ProjectHubData["clientRequest"] = openRequest
    ? { words: openRequest.description, about: openRequest.title, unanswered: pending !== null, canReply: true }
    : null;
  // Changes asked with the decision itself: the words are on the approval record, and there is nothing to reply to.
  if (!pending && latestReview && asksForChange(reviewStatus)) {
    const { data } = await supabase
      .from("design_approvals")
      .select("comment")
      .eq("design_review_id", latestReview.id)
      .order("created_at", { ascending: false })
      .limit(1);
    clientRequest = { words: data?.[0]?.comment ?? "", about: null, unanswered: true, canReply: false };
  }

  const state = designState.data?.[0];
  const stageLabel = order ? (PRODUCTION_STATUS_LABELS[order.status as ProductionStatus] ?? order.status) : "";

  return {
    siteAddress: project.data?.site_address ?? null,
    journey,
    facts: {
      projectId,
      isAdmin,
      isKitchen,
      rooms: roomList,
      furnitureCount: furnitureRows.length,
      kitchenShape:
        kitchen
          ? kitchenShapeOf(furnitureRows.filter((f) => f.room_id === kitchen.id && f.category !== "wall").map((f) => f.rotation_deg))
          : null,
      measurementAt: measurement?.startsAt ?? null,
      quotation: quotation
        ? { id: quotation.id, number: quotation.quotation_number, version: quotation.version_number, total: formatMoney(String(quotation.total_amount), quotation.currency) }
        : null,
      latestReview: latestReview
        ? { number: latestReview.review_number, status: reviewStatus ?? latestReview.status, publishedAt: latestReview.published_at, decidedAt: latestReview.decided_at }
        : null,
      order: order ? { id: order.id, stageLabel } : null,
      installationAt: installation?.planned_start ?? agreedInstallation?.startsAt ?? null,
    },
    designState: state
      ? { designChanged: Boolean(state.design_changed) && approved !== null, approvedNumber: approved?.review_number ?? null }
      : null,
    designCard,
    awaitingReview: awaiting ? { number: awaiting.review_number, publishedAt: awaiting.published_at } : null,
    order: order ? { id: order.id, status: order.status, stageLabel } : null,
    offer: quotation ? { status: quotation.status, pricingComplete: quotation.pricing_complete } : null,
    clientRequest,
    newerVersionWaiting: order && awaiting ? awaiting.review_number : null,
    appointments: appointmentRows,
    timeline: (timeline.data ?? [])
      .map((row) => ({ occurredAt: row.occurred_at, title: dbTextSq(row.title), detail: row.detail ? dbDetailSq(row.event_type, row.detail) : null }))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, 8),
    hasManufacturingSnapshot: (snapshot.count ?? 0) > 0,
    renders: await loadRenders(supabase, projectId),
  };
}
