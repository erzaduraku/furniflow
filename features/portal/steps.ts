/*
 * "Ku jemi" as the client sees it (pure): from the project's status, its published versions and the measurement
 * appointment. Never tasks, people or notes.
 */

export const PROJECT_STEPS = ["measure", "design", "approval", "production", "installation"] as const;
export type ProjectStep = (typeof PROJECT_STEPS)[number];
export type StepState = "done" | "current" | "later";

type Input = {
  status: string;
  /** Newest version first. */
  reviews: readonly { status: string }[];
  appointments: readonly { kind: string; status: string }[];
};

/** Index of the current step; the number of steps when everything is finished. */
export function projectStep({ status, reviews, appointments }: Input): number {
  if (status === "installed" || status === "completed") return PROJECT_STEPS.length;
  if (status === "ready_for_installation") return 4;
  if (status === "in_production" || status === "approved") return 3;
  const latest = reviews.find((r) => r.status !== "superseded");
  if (latest?.status === "awaiting_approval") return 2;
  if (latest?.status === "approved") return 3;
  if (reviews.length > 0) return 1;
  return appointments.some((a) => a.kind === "measurement" && a.status !== "done" && a.status !== "cancelled") ? 0 : 1;
}

export const projectSteps = (current: number): { key: ProjectStep; state: StepState }[] =>
  PROJECT_STEPS.map((key, i) => ({ key, state: i < current ? "done" : i === current ? "current" : "later" }));

/** Finished or cancelled projects take no more requests. */
export const isClosedProject = (status: string) => status === "completed" || status === "cancelled";
