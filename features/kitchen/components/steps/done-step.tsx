"use client";

import { useMemo, useState, type ReactNode } from "react";

import { designButton } from "@/components/layout/design";
import { selectIsDirty as layoutIsDirty, useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { selectIsDirty as roomIsDirty, useRoomEditor } from "@/features/rooms/store/editor-store";
import { newQuotationHref } from "@/features/quotations/offer-href";
import { adviseKitchen, countAdvice } from "@/lib/kitchen/advise";
import { currentFinishes, FRONT_FINISHES, WORKTOP_FINISHES } from "@/lib/kitchen/finishes";
import { kitchenShape, kitchenSummary, lacksWorktopMaterial } from "@/lib/kitchen/summary";

import { DONE_LABELS as L, KITCHEN_LABELS, PRICE_LABELS } from "../../labels";
import { estimateKitchen } from "../../price";
import { flushKitchen } from "../../saving";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { priceText } from "../price-text";
import { Card, StepLayout } from "../wizard-ui";
import { WorkshopBlockers } from "./workshop-blockers";

function Tile({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-lg border p-4">
      <h2 className="text-[13px] font-semibold text-ink-2">{title}</h2>
      {children}
    </div>
  );
}

export function DoneStep() {
  const { project, pricing, go } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const roomId = useKitchenWizard((s) => s.roomId);
  const fillers = useLayoutEditor((s) => s.fillers);
  const layoutDirty = useLayoutEditor(layoutIsDirty);
  const roomDirty = useRoomEditor(roomIsDirty);
  const edited = useLayoutEditor((s) => s.revision > 0);
  const roomEdited = useRoomEditor((s) => s.revision > 0);
  const roomVersion = useRoomEditor((s) => s.baseUpdatedAt);
  const baseline = useLayoutEditor((s) => s.baseline);
  const [sending, setSending] = useState<"idle" | "saving" | "failed">("idle");
  const data = useMemo(() => {
    if (!room || !layout) return null;
    const ctx = roomContext(room);
    const advice = countAdvice(adviseKitchen(ctx, layout, undefined, fillers));
    const open = validateLayout(ctx, layout).length + advice.warning;
    return {
      summary: kitchenSummary(layout),
      shape: kitchenShape(ctx, layout),
      open,
      advice,
      estimate: pricing ? estimateKitchen(layout, pricing) : null,
    };
  }, [room, layout, pricing, fillers]);
  if (!room || !layout || !data) return null;

  const { summary, estimate } = data;
  const finishes = currentFinishes(layout);
  const xs = room.walls.map((w) => w.start.x);
  const ys = room.walls.map((w) => w.start.y);
  const offer = pricing?.offer ?? null;
  const status = estimate?.workshop ?? "blocked";
  const savedAt = [roomVersion, ...[baseline.cabinets, baseline.countertops, baseline.objects ?? {}].flatMap((rows) => Object.values(rows).map((r) => r.updatedAt))];
  const stale = edited || roomEdited || savedAt.some((at) => Date.parse(at) > Date.parse(offer?.quotedAt ?? ""));
  const quotationsHref = pricing?.offerHref ?? newQuotationHref(project.id);
  const empty = layout.cabinets.length === 0;
  // The client page publishes what is saved, so nothing may be left behind here.
  const send = async () => {
    setSending("saving");
    const saved = await flushKitchen();
    setSending(saved ? "idle" : "failed");
    if (saved) window.location.assign(`/projects/${project.id}/client`);
  };
  const link = (href: string, label: string, variant: "primary" | "secondary" = "secondary") => (
    <a href={href} className={designButton(variant, "h-13 w-full justify-center")}>
      {label}
    </a>
  );

  return (
    <StepLayout
      side="right"
      panel={
        <>
          <h2 className="text-lg font-semibold">{L.next}</h2>
          {(layoutDirty || roomDirty) && (
            <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-[13px] text-attention-foreground">
              {L.unsaved}
            </p>
          )}
          <button type="button" onClick={() => void send()} disabled={empty || sending === "saving"} aria-describedby={empty ? "send-reason" : undefined} className={designButton("primary", "h-13 w-full justify-center")}>
            {sending === "saving" ? L.sending : L.send}
          </button>
          {empty && (
            <p id="send-reason" className="text-[13px] text-muted-foreground">
              {L.sendEmpty}
            </p>
          )}
          {sending === "failed" && (layoutDirty || roomDirty) && (
            <p role="alert" className="text-[13px] text-destructive">
              {L.sendFailed}
            </p>
          )}
          {link(`/projects/${project.id}/rooms/${roomId}/furniture`, L.open3d)}
          {pricing?.manual?.canQuote && link(quotationsHref, L.openOffer)}
          {offer && !offer.quotationId && link(`/quotations/new?project=${project.id}`, L.makeOffer)}
          {offer?.quotationId && !stale && link(`/quotations/${offer.quotationId}/pdf`, L.downloadOffer)}
          {offer?.quotationId && stale && (
            <>
              {link(`/quotations/${offer.quotationId}`, L.openOffer)}
              <p className="text-[13px] text-attention-foreground">{L.offerStale}</p>
            </>
          )}
          {link(`/projects/${project.id}/manufacturing`, L.cutting)}
          <div className="border-t pt-3">
            <p className="font-semibold text-muted-2">{L.production}</p>
            <p className="text-[13px] text-muted-foreground">{L.productionHint}</p>
          </div>
          <button type="button" onClick={() => go("rregullo")} className={designButton("secondary", "mt-auto self-start")}>
            {L.backToAdjust}
          </button>
        </>
      }
    >
      {lacksWorktopMaterial(layout) && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg bg-attention-soft px-4 py-1.5 text-sm text-attention-foreground">
          <p>{L.noWorktopMaterial}</p>
          <button type="button" onClick={() => go("kuzhina")} className="min-h-11 font-semibold underline">
            {L.toKitchen}
          </button>
        </div>
      )}
      <Card className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{L.title}</h1>
          <p className="text-[13px] text-muted-foreground">{pricing?.manual ? L.hintNoPrice : L.hint}</p>
        </div>
        <div className="grid gap-3.5 md:grid-cols-2">
          <Tile title={L.kitchen}>
            <p className="text-xl font-semibold">{L.size(L.shapes[data.shape], Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))}</p>
            <p className="text-sm text-muted-foreground">
              {[L.units(summary.base, summary.tall, summary.uppers), summary.hood ? KITCHEN_LABELS.sum.hood : null, summary.fillers ? KITCHEN_LABELS.sum.fillers(summary.fillers) : null].filter(Boolean).join(" · ")}
            </p>
            <p className="text-sm text-muted-foreground">
              {L.materials(FRONT_FINISHES.find((f) => f.id === finishes.fronts)?.label ?? L.other, WORKTOP_FINISHES.find((f) => f.id === finishes.worktop)?.label ?? L.other)} · {summary.worktopM.toFixed(2)} m
            </p>
          </Tile>
          <Tile title={L.check}>
            <p className={data.open === 0 ? "text-xl font-semibold text-success" : "text-xl font-semibold text-attention-foreground"}>{data.open === 0 ? L.noProblems : L.problems(data.open)}</p>
            <p className="text-sm text-muted-foreground">{L.advisor(data.advice.warning, data.advice.idea)}</p>
            {data.open === 0 ? (
              <p className="text-sm text-muted-foreground">{L.noProblemsHint}</p>
            ) : (
              <button type="button" onClick={() => go("rregullo")} className="min-h-11 text-sm font-medium text-primary underline">
                {L.toAdvice}
              </button>
            )}
          </Tile>
          <Tile title={L.workshop}>
            {L.workshopRows.map((row) => (
              <p key={row} className="flex justify-between gap-3 text-sm">
                {row}
                <span className={status === "ready" ? "font-semibold text-success" : "font-semibold text-attention-foreground"}>{L.workshopStatus[status]}</span>
              </p>
            ))}
            <WorkshopBlockers blockers={estimate?.blockers ?? []} projectId={project.id} isAdmin={project.isAdmin} toKitchen={() => go("kuzhina")} />
          </Tile>
          <Tile title={L.offer}>
            {pricing?.manual?.canQuote ? (
              <>
                <a href={quotationsHref} className="text-xl font-semibold text-primary hover:underline">{L.typePrice}</a>
                <p className="text-sm text-muted-foreground">{L.typePriceHint}</p>
              </>
            ) : offer && estimate ? (
              <>
                <p className="text-xl font-semibold">{priceText(estimate)}</p>
                <p className="text-sm text-muted-foreground">{L.validity(offer.validityDays)}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{project.isAdmin ? PRICE_LABELS.none : L.adminPrice}</p>
            )}
          </Tile>
        </div>
        <p className="rounded-lg bg-surface-2/60 p-4 text-sm">{L.after}</p>
      </Card>
    </StepLayout>
  );
}
