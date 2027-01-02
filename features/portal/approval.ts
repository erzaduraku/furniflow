/*
 * The client's approval and what follows it (pure): the signature, whether an offer can still be approved, the progress
 * of the order and the calendar file.
 */

/** The signature is drawn in this box; the stored path is in its units. */
export const SIGNATURE_BOX = { width: 300, height: 96 } as const;
/** The same rule as the database's check. */
export const SIGNATURE_PATTERN = /^[ML0-9 ]+$/;
export const SIGNATURE_MAX = 20_000;
/** Fewer points than this is a dot or a slip of the finger, not a signature. */
const SIGNATURE_MIN_POINTS = 12;

export type Point = { x: number; y: number };

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value)));

/** A position on the drawn box, whatever its size on screen. */
export const boxPoint = (at: Point, box: { width: number; height: number }): Point => ({
  x: clamp((at.x / box.width) * SIGNATURE_BOX.width, SIGNATURE_BOX.width),
  y: clamp((at.y / box.height) * SIGNATURE_BOX.height, SIGNATURE_BOX.height),
});

export function signaturePath(strokes: readonly (readonly Point[])[]): string {
  let path = "";
  for (const stroke of strokes) {
    for (const [i, { x, y }] of stroke.entries()) {
      const part = `${path ? " " : ""}${i === 0 ? "M" : "L"}${x} ${y}`;
      if (path.length + part.length > SIGNATURE_MAX) return path;
      path += part;
    }
  }
  return path;
}

export const isSigned = (strokes: readonly (readonly Point[])[]) => strokes.reduce((n, s) => n + s.length, 0) >= SIGNATURE_MIN_POINTS;

export type ApprovalBlock = "expired" | "changed" | "rejected";

/** Why a version with an offer cannot be approved now; the database refuses the same cases. */
export function approvalBlock(
  review: { quotationId: string | null },
  offer: { id: string; status: string; supersededAt: string | null; validUntil: string | null } | null,
  today: string,
): ApprovalBlock | null {
  if (!review.quotationId) return null;
  if (!offer || offer.id !== review.quotationId || offer.supersededAt) return "changed";
  if (offer.status === "accepted") return null;
  if (offer.status === "rejected") return "rejected";
  if (offer.status !== "sent" && offer.status !== "viewed") return offer.status === "expired" ? "expired" : "changed";
  return !offer.validUntil || offer.validUntil < today ? "expired" : null;
}

// ---------------------------------------------------------------------------------------------------- the order

export type OrderFacts = {
  /** The production order's status; null while there is no order yet. */
  stage: string | null;
  approvedAt: string | null;
  materialsAt: string | null;
  productionAt: string | null;
  controlAt: string | null;
  installStart: string | null;
  installEnd: string | null;
};

export const CLIENT_STAGES = ["preparing", "materials", "production", "control", "ready", "installing", "done"] as const;
export type ClientStage = (typeof CLIENT_STAGES)[number];

const STAGES: Record<string, { stage: ClientStage; percent: number; step: number }> = {
  design_approved: { stage: "preparing", percent: 10, step: 1 },
  materials_preparation: { stage: "materials", percent: 25, step: 1 },
  cutting: { stage: "production", percent: 40, step: 2 },
  edge_banding: { stage: "production", percent: 50, step: 2 },
  drilling: { stage: "production", percent: 60, step: 2 },
  assembly: { stage: "production", percent: 70, step: 2 },
  quality_control: { stage: "control", percent: 80, step: 3 },
  ready_for_installation: { stage: "ready", percent: 90, step: 4 },
  installation: { stage: "installing", percent: 95, step: 4 },
  completed: { stage: "done", percent: 100, step: 5 },
};
const NO_ORDER = { stage: "preparing" as ClientStage, percent: 5, step: 1 };

export const ORDER_STEPS = ["approved", "materials", "production", "control", "installation"] as const;
export type OrderStep = { key: (typeof ORDER_STEPS)[number]; state: "done" | "current" | "later"; at: string | null };

export function orderProgress(facts: OrderFacts): { stage: ClientStage; percent: number; steps: OrderStep[] } {
  const now = (facts.stage && STAGES[facts.stage]) || NO_ORDER;
  const dates: Record<(typeof ORDER_STEPS)[number], string | null> = {
    approved: facts.approvedAt,
    materials: facts.materialsAt,
    production: facts.productionAt,
    control: facts.controlAt,
    installation: facts.installStart,
  };
  return {
    stage: now.stage,
    percent: now.percent,
    steps: ORDER_STEPS.map((key, i) => {
      // Nothing is being worked on before the workshop has made the order.
      const state = i < now.step ? "done" : i === now.step && facts.stage ? "current" : "later";
      // The installation date is a plan and is shown before it comes; the other dates only once the step is reached.
      return { key, state, at: state === "later" && key !== "installation" ? null : dates[key] };
    }),
  };
}

// ---------------------------------------------------------------------------------------------------- calendar

const icsTime = (value: string) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (value: string) => value.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** One event as an .ics file. */
export function calendarFile(event: { uid: string; title: string; start: string; end: string; now: Date }): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FurniFlow//Portal//SQ",
    "BEGIN:VEVENT",
    `UID:${event.uid}@furniflow`,
    `DTSTAMP:${icsTime(event.now.toISOString())}`,
    `DTSTART:${icsTime(event.start)}`,
    `DTEND:${icsTime(event.end)}`,
    `SUMMARY:${icsText(event.title)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
