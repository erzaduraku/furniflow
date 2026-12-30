import { Check } from "lucide-react";

import { WizardLink } from "@/features/kitchen/components/wizard-link";
import { cn } from "@/lib/utils";

import type { HubStep } from "../../hub";
import { HUB_LABELS } from "../../labels";

const CIRCLE = {
  done: "bg-primary text-primary-foreground",
  current: "bg-attention text-white",
  later: "bg-muted text-muted-foreground",
} as const;

/** Large journey: numbered circles, ✓ for done, amber for the current step, a one-line summary under each. */
export function JourneySteps({ steps }: { steps: HubStep[] }) {
  return (
    <section aria-label={HUB_LABELS.journeyTitle} className="rounded-xl border bg-card p-4 sm:p-5">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {steps.map((step, index) => {
          const body = (
            <>
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold", CIRCLE[step.state])} aria-hidden>
                {step.state === "done" ? <Check className="size-5" strokeWidth={2.5} /> : index + 1}
              </span>
              <span className={cn("text-[15px] font-semibold", step.state === "current" && "text-attention-foreground", step.state === "later" && "text-muted-foreground")}>
                {step.label}
              </span>
              <span className="text-xs text-muted-foreground">{step.summary}</span>
            </>
          );
          const className = "flex h-full min-h-11 flex-col items-start gap-2 rounded-lg p-2";
          return (
            <li key={step.label} aria-current={step.state === "current" ? "step" : undefined}>
              {step.href ? (
                <WizardLink href={step.href} className={cn(className, "hover:bg-accent/60")}>
                  {body}
                </WizardLink>
              ) : (
                <div className={className}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
