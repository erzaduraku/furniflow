import { cn } from "@/lib/utils";

import { stepState, type Journey } from "../journey";
import { JOURNEY_LABELS, JOURNEY_STEP_LABELS } from "../labels";

const BAR: Record<ReturnType<typeof stepState>, string> = {
  done: "bg-primary",
  current: "bg-attention",
  later: "bg-step-later",
};

/** Compact journey: six small bars (green = done, amber = current, grey = later). */
export function JourneyBar({ journey, className }: { journey: Journey; className?: string }) {
  const summary = journey.cancelled
    ? JOURNEY_LABELS.cancelled
    : JOURNEY_STEP_LABELS.map((label, index) => {
        const state = stepState(journey, index);
        return `${label}: ${state === "done" ? JOURNEY_LABELS.stepDone : state === "current" ? JOURNEY_LABELS.stepCurrent : JOURNEY_LABELS.stepLater}`;
      }).join(", ");
  return (
    <div role="img" aria-label={summary} className={cn("flex w-full max-w-35 gap-[3px]", className)}>
      {JOURNEY_STEP_LABELS.map((label, index) => (
        <span key={label} title={label} className={cn("h-1.5 flex-1 rounded-full", BAR[stepState(journey, index)])} />
      ))}
    </div>
  );
}
