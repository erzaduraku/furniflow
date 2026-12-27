import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

import { PORTAL } from "../../labels";
import { projectSteps } from "../../steps";

/** "Ku jemi": five steps, the current one with the thick ring. */
export function ProjectSteps({ current }: { current: number }) {
  const steps = projectSteps(current);
  return (
    <ol className="isolate flex">
      {steps.map(({ key, state }, i) => (
        <li key={key} aria-current={state === "current" ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
          {i > 0 && <span aria-hidden className={cn("absolute top-3 right-1/2 h-0.5 w-full", state === "later" ? "bg-line-strong" : "bg-primary")} />}
          <span
            className={cn(
              "relative z-10 flex size-6 items-center justify-center rounded-full border-2 bg-card",
              state === "done" && "border-primary bg-primary text-primary-foreground",
              state === "current" && "border-[3px] border-primary",
              state === "later" && "border-step-later",
            )}
          >
            {state === "done" && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
          </span>
          <span className={cn("text-xs", state === "current" ? "font-bold" : state === "later" ? "text-muted-foreground" : "text-ink-2")}>
            {PORTAL.steps[key]}
            {state !== "later" && <span className="sr-only">, {state === "done" ? PORTAL.stepDone : PORTAL.stepCurrent}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
