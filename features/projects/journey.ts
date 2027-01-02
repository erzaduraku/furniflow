// The 6-step project journey (Matja → Dizajni → Oferta → Miratimi → Prodhimi → Montimi), derived from data.
// Pure: no React, no database. Used by the dashboard, project list, customer profile and project hub.

import { JOURNEY_STEP_LABELS, NEXT_STEP_LABELS } from "./labels";

export const JOURNEY_STEP_COUNT = JOURNEY_STEP_LABELS.length;

/** Index of "Prodhimi". */
export const PRODUCTION_STEP = 4;

/** Index of the current step 0–5, `JOURNEY_STEP_COUNT` when everything is done. */
export type JourneyIndex = number;

export type JourneyInput = {
  status: string;
  roomCount: number;
  /** Statuses of the project's quotations that are not superseded (empty when not visible to the user). */
  quotationStatuses: readonly string[];
  /** `latestReviewStatus` of the project's design versions, or null when none is published. */
  latestReviewStatus: string | null;
  /** Status of the latest production order that is not cancelled, or null. */
  productionStatus: string | null;
  /** The newest version was approved without an offer and none is accepted yet (`projectsAwaitingPrice`). */
  priceMissing?: boolean;
};

export type Journey = {
  current: JourneyIndex;
  cancelled: boolean;
};

const WAITING_QUOTATION = new Set(["sent", "viewed"]);
const OPEN_QUOTATION = new Set(["draft", "pending_approval", "sent", "viewed", "accepted"]);
const INSTALLATION_STAGES = new Set(["ready_for_installation", "installation"]);

type ReviewRow = { status: string; review_number: number; published_at: string };
type RequestRow = { status: string; created_at: string };

/** Change requests the workshop still has to act on. */
const UNANSWERED_REQUESTS = new Set(["submitted", "under_review", "in_progress"]);

export const isUnanswered = (request: Pick<RequestRow, "status">) => UNANSWERED_REQUESTS.has(request.status);

export const asksForChange = (status: string | null) => status === "changes_requested" || status === "rejected";

/** The newest design version that is not superseded. */
export function newestReview<T extends Pick<ReviewRow, "status" | "review_number">>(reviews: readonly T[]): T | null {
  return reviews.reduce<T | null>((best, r) => (r.status !== "superseded" && (!best || r.review_number > best.review_number) ? r : best), null);
}

/** Unanswered requests that no published version is newer than. */
export function pendingRequests<T extends RequestRow>(requests: readonly T[], newest: Pick<ReviewRow, "published_at"> | null): T[] {
  return requests.filter((r) => isUnanswered(r) && (!newest || Date.parse(r.created_at) >= Date.parse(newest.published_at)));
}

/** A request sent from the phone leaves the version "awaiting": it counts as changes requested. */
export function latestReviewStatus(reviews: readonly ReviewRow[], requests: readonly RequestRow[]): string | null {
  const newest = newestReview(reviews);
  if (!newest) return null;
  return newest.status === "awaiting_approval" && pendingRequests(requests, newest).length > 0 ? "changes_requested" : newest.status;
}

export type DesignAction = "kitchen" | "create_offer" | "design" | "price" | "send";

/** What is really missing while the project is at "Dizajni" or "Oferta". */
export function nextDesignAction(facts: { isKitchen: boolean; furnitureCount: number; isAdmin: boolean; offer: { status: string; pricingComplete: boolean } | null }): DesignAction {
  // Other project types can have an offer without anything drawn.
  if (facts.furnitureCount === 0 && (facts.isKitchen || !facts.offer)) return "kitchen";
  // An expired offer cannot be sent any more: a new one is needed.
  if (!facts.offer || facts.offer.status === "expired") return facts.isAdmin ? "create_offer" : "design";
  const draft = facts.offer.status === "draft" || facts.offer.status === "pending_approval";
  return draft && !facts.offer.pricingComplete ? "price" : "send";
}

export function deriveJourney(input: JourneyInput): Journey {
  const { status } = input;
  if (status === "cancelled") return { current: 0, cancelled: true };
  if (status === "completed" || status === "installed" || input.productionStatus === "completed") {
    return { current: JOURNEY_STEP_COUNT, cancelled: false };
  }
  if (status === "ready_for_installation" || (input.productionStatus && INSTALLATION_STAGES.has(input.productionStatus))) {
    return { current: 5, cancelled: false };
  }
  // A started order keeps its step even when a newer version waits for the client.
  if (status === "in_production" || input.productionStatus) return { current: PRODUCTION_STEP, cancelled: false };
  // The newest design version wins over the offer and over the saved project status.
  if (asksForChange(input.latestReviewStatus)) return { current: 1, cancelled: false };
  if (input.latestReviewStatus === "awaiting_approval") return { current: 3, cancelled: false };
  // Approved without a price: nothing goes to the workshop before the admin's offer is sent and accepted.
  if (input.priceMissing) return { current: input.quotationStatuses.some((value) => WAITING_QUOTATION.has(value)) ? 3 : 2, cancelled: false };
  if (input.latestReviewStatus === "approved" || status === "approved") return { current: PRODUCTION_STEP, cancelled: false };
  if (status === "waiting_for_client_approval" || input.quotationStatuses.some((value) => WAITING_QUOTATION.has(value))) {
    return { current: 3, cancelled: false };
  }
  if (input.quotationStatuses.some((value) => OPEN_QUOTATION.has(value))) return { current: 2, cancelled: false };
  if (status === "designing" || input.roomCount > 0) return { current: 1, cancelled: false };
  return { current: 0, cancelled: false };
}

export type StepState = "done" | "current" | "later";

export function stepState(journey: Journey, index: number): StepState {
  if (journey.cancelled) return "later";
  if (index < journey.current) return "done";
  return index === journey.current ? "current" : "later";
}

export function currentStepLabel(journey: Journey): string | null {
  if (journey.cancelled || journey.current >= JOURNEY_STEP_COUNT) return null;
  return JOURNEY_STEP_LABELS[journey.current] ?? null;
}

export type NextStepContext = {
  /** Formatted date of the next measurement appointment, if any. */
  measurementAt: string | null;
  /** Label of the current production stage when an order exists. */
  productionStageLabel: string | null;
  /** Formatted planned installation date, if any. */
  installationAt: string | null;
  changeRequested?: boolean;
};

export type NextStep = { text: string; tone: "attention" | "success" | "muted" };

/** One line saying what has to happen next. */
export function describeNextStep(journey: Journey, context: NextStepContext): NextStep {
  if (journey.cancelled) return { text: NEXT_STEP_LABELS.cancelled, tone: "muted" };
  switch (journey.current) {
    case 0:
      return context.measurementAt
        ? { text: NEXT_STEP_LABELS.measureAt(context.measurementAt), tone: "success" }
        : { text: NEXT_STEP_LABELS.measure, tone: "attention" };
    case 1:
      return { text: context.changeRequested ? NEXT_STEP_LABELS.changeRequested : NEXT_STEP_LABELS.design, tone: "attention" };
    case 2:
      return { text: NEXT_STEP_LABELS.quotation, tone: "attention" };
    case 3:
      return { text: NEXT_STEP_LABELS.approval, tone: "muted" };
    case 4:
      return context.productionStageLabel
        ? { text: NEXT_STEP_LABELS.inWorkshop(context.productionStageLabel), tone: "success" }
        : { text: NEXT_STEP_LABELS.productionOrder, tone: "attention" };
    case 5:
      return context.installationAt
        ? { text: NEXT_STEP_LABELS.installationAt(context.installationAt), tone: "success" }
        : { text: NEXT_STEP_LABELS.installation, tone: "attention" };
    default:
      return { text: NEXT_STEP_LABELS.done, tone: "success" };
  }
}
