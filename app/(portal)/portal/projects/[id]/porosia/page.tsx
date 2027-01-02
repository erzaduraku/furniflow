import type { Metadata } from "next";
import { CalendarPlus, Check, Phone } from "lucide-react";
import { redirect } from "next/navigation";

import { orderProgress } from "@/features/portal/approval";
import { BackLink, CallLink, footerButton, PhoneCard, PhoneScreen, ScreenTitle } from "@/features/portal/components/phone/phone-ui";
import { PORTAL } from "@/features/portal/labels";
import { portalHref } from "@/features/portal/links";
import { getOrderFacts } from "@/features/portal/queries/order-queries";
import { loadPortalProject } from "@/features/portal/queries/screen-queries";
import { formatDayMonthSq, formatLongDay, formatTimeSq } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const L = PORTAL.order;

export const metadata: Metadata = { title: L.title };

const AFTER_APPROVAL = ["approved", "in_production", "ready_for_installation", "installed", "completed"];

export default async function OrderPage({ params }: PageProps<"/portal/projects/[id]/porosia">) {
  const project = await loadPortalProject((await params).id);
  const facts = await getOrderFacts(await createClient(), project.id);
  // It opens after approval.
  if (!facts.stage && project.review?.status !== "approved" && !AFTER_APPROVAL.includes(project.status)) redirect(portalHref(project.id, "detajet"));
  const { stage, percent, steps } = orderProgress(facts);
  const window = facts.installStart && facts.installEnd ? `${formatLongDay(facts.installStart)} · ${formatTimeSq(facts.installStart)}–${formatTimeSq(facts.installEnd)}` : null;

  return (
    <PhoneScreen
      header={
        <>
          <BackLink href={portalHref(project.id, "detajet")} />
          <ScreenTitle title={stage === "done" ? L.done : facts.stage ? L.heading : L.approved} hint={L.hint} size="text-[22px]" />
        </>
      }
      footer={
        project.contact.phone ? (
          <CallLink phone={project.contact.phone} className={cn(footerButton("secondary"), "gap-2")}>
            <Phone className="size-5" aria-hidden /> {PORTAL.callWorkshop}
          </CallLink>
        ) : undefined
      }
      className="gap-3 py-3.5"
    >
      <PhoneCard>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-base font-bold">{L.stages[stage]}</p>
          <p className="text-base font-bold text-primary tabular-nums">{percent}%</p>
        </div>
        <div role="progressbar" aria-label={L.progress} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="my-2.5 h-2.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        {window ? (
          <>
            <p className="text-sm">
              {L.install} <strong>{window}</strong>
            </p>
            <a href={`/portal/projects/${project.id}/porosia/kalendari`} className={cn(footerButton("secondary"), "mt-3 h-11 w-full gap-2 text-sm")}>
              <CalendarPlus className="size-4.5" aria-hidden /> {L.calendar}
            </a>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{L.installLater}</p>
        )}
      </PhoneCard>

      <PhoneCard>
        <ol>
          {steps.map((step, i) => (
            <li key={step.key} aria-current={step.state === "current" ? "step" : undefined} className="relative flex gap-3 pb-4 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden className={cn("absolute top-6.5 bottom-0 left-3 w-0.5", step.state === "done" ? "bg-primary" : "bg-border")} />}
              <span
                aria-hidden
                className={cn(
                  "flex size-6.5 shrink-0 items-center justify-center rounded-full border-2",
                  step.state === "done" ? "border-primary bg-primary text-primary-foreground" : step.state === "current" ? "border-4 border-primary" : "border-line-strong",
                )}
              >
                {step.state === "done" && <Check className="size-3.5" />}
              </span>
              <div>
                <p className={cn("text-sm", step.state === "current" ? "font-bold" : step.state === "later" && "text-muted-foreground")}>{L.steps[step.key](step.state)}</p>
                {step.key === "installation" && window ? (
                  <p className="text-[13px] text-muted-foreground">{window}</p>
                ) : step.at ? (
                  <p className="text-[13px] text-muted-foreground">{formatDayMonthSq(step.at)}</p>
                ) : (
                  step.state === "current" && <p className="text-[13px] text-muted-foreground">{L.now}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </PhoneCard>

      {stage !== "done" && (
        <PhoneCard>
          <h2 className="mb-2.5 text-[15px] font-semibold">{L.before.title}</h2>
          <ul className="list-disc space-y-1.5 pl-4.5 text-sm">
            <li>{L.before.room}</li>
            <li>{L.before.utilities}</li>
            <li>{L.before.home(facts.installStart ? formatTimeSq(facts.installStart) : null)}</li>
          </ul>
        </PhoneCard>
      )}
    </PhoneScreen>
  );
}
