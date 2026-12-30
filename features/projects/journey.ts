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
  /** Statuses of the project's design reviews. */
  reviewStatuses: readonly string[];
  /** Status of the latest production order that is not cancelled, or null. */
  productionStatus: string | null;
};

export type Journey = {
  current: JourneyIndex;
  cancelled: boolean;
};

const WAITING_QUOTATION = new Set(["sent", "viewed"]);
const OPEN_QUOTATION = new Set(["draft", "pending_approval", "sent", "viewed", "accepted"]);
const INSTALLATION_STAGES = new Set(["ready_for_installation", "installation"]);

export function deriveJourney(input: JourneyInput): Journey {
  const { status } = input;
  if (status === "cancelled") return { current: 0, cancelled: true };
  if (status === "completed" || status === "installed" || input.productionStatus === "completed") {
    return { current: JOURNEY_STEP_COUNT, cancelled: false };
  }
  if (status === "ready_for_installation" || (input.productionStatus && INSTALLATION_STAGES.has(input.productionStatus))) {
    return { current: 5, cancelled: false };
  }
  if (status === "in_production" || status === "approved" || input.productionStatus || input.reviewStatuses.includes("approved")) {
    return { current: 4, cancelled: false };
  }
  if (
    status === "waiting_for_client_approval" ||
    input.reviewStatuses.includes("awaiting_approval") ||
    input.quotationStatuses.some((value) => WAITING_QUOTATION.has(value))
  ) {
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
      return { text: NEXT_STEP_LABELS.design, tone: "attention" };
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
