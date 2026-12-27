// Rules of the client portal. Transitions mirror the database functions in `20261217090000_client_portal`.

import { CATEGORY_LABELS, CHANGE_REQUEST_STATUS_LABELS, DECISION_LABELS, REVIEW_STATUS_LABELS } from "./labels";

export const CHANGE_REQUEST_CATEGORIES = [
  "room_dimensions",
  "furniture_dimensions",
  "cabinet_configuration",
  "materials",
  "colors",
  "handles_accessories",
  "furniture_placement",
  "other",
] as const;
export type ChangeRequestCategory = (typeof CHANGE_REQUEST_CATEGORIES)[number];

export const CHANGE_REQUEST_STATUSES = [
  "submitted",
  "under_review",
  "in_progress",
  "waiting_for_client",
  "resolved",
  "rejected",
  "cancelled",
] as const;
export type ChangeRequestStatus = (typeof CHANGE_REQUEST_STATUSES)[number];

export const OPEN_CHANGE_REQUEST_STATUSES: readonly ChangeRequestStatus[] = ["submitted", "under_review", "in_progress", "waiting_for_client"];

/** Mirrors `private.change_request_status_allowed`. */
export const CHANGE_REQUEST_TRANSITIONS: Record<ChangeRequestStatus, readonly ChangeRequestStatus[]> = {
  submitted: ["under_review", "in_progress", "waiting_for_client", "resolved", "rejected", "cancelled"],
  under_review: ["in_progress", "waiting_for_client", "resolved", "rejected", "cancelled"],
  in_progress: ["under_review", "waiting_for_client", "resolved", "rejected", "cancelled"],
  waiting_for_client: ["under_review", "in_progress", "resolved", "rejected", "cancelled"],
  resolved: [],
  rejected: [],
  cancelled: [],
};

export function isChangeRequestStatus(value: string): value is ChangeRequestStatus {
  return (CHANGE_REQUEST_STATUSES as readonly string[]).includes(value);
}

export function canMoveChangeRequest(from: string, to: string): boolean {
  if (!isChangeRequestStatus(from) || !isChangeRequestStatus(to)) return false;
  return from === to || CHANGE_REQUEST_TRANSITIONS[from].includes(to);
}

/** What the requesting client may do with a request in this status. */
export function clientChangeRequestActions(status: string): { cancel: boolean; reply: boolean } {
  const open = (OPEN_CHANGE_REQUEST_STATUSES as readonly string[]).includes(status);
  return { cancel: open, reply: status === "waiting_for_client" };
}

export const DESIGN_DECISIONS = ["approved", "changes_requested", "rejected"] as const;
export type DesignDecision = (typeof DESIGN_DECISIONS)[number];

export const REVIEW_STATUSES = ["awaiting_approval", "approved", "changes_requested", "rejected", "superseded"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const QUOTATION_RESPONSES = ["accepted", "rejected", "comment"] as const;
export type QuotationResponse = (typeof QUOTATION_RESPONSES)[number];

const label = <K extends string>(labels: Record<K, string>, value: string): string => (value in labels ? labels[value as K] : value.replaceAll("_", " "));

export const categoryLabel = (value: string) => label(CATEGORY_LABELS, value);
export const changeRequestStatusLabel = (value: string) => label(CHANGE_REQUEST_STATUS_LABELS, value);
export const reviewStatusLabel = (value: string) => label(REVIEW_STATUS_LABELS, value);
export const decisionLabel = (value: string) => label(DECISION_LABELS, value);

/** Statuses of a client-visible quotation in which the client may still accept or reject it. */
export function quotationOpenForDecision(q: { status: string; supersededAt: string | null; validUntil: string | null }, today: string): boolean {
  return (q.status === "sent" || q.status === "viewed") && !q.supersededAt && !!q.validUntil && q.validUntil >= today;
}
