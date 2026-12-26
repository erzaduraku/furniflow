"use client";

import { useMemo, useState } from "react";

import { designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext } from "@/features/furniture/layout/collision";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { editKitchen } from "@/lib/kitchen/edit";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import type { FitChange } from "@/lib/kitchen/fit-changes";
import { applyFinishes, currentFinishes, FRONT_FINISHES, HANDLE_FINISHES, keptFinishes, WORKTOP_FINISHES, type KitchenFinishes } from "@/lib/kitchen/finishes";
import { kitchenSummary } from "@/lib/kitchen/summary";
import { templateById } from "@/lib/templates";

import { applyLayout } from "../../apply";
import { FITTED_LABELS as L, KITCHEN_LABELS, PRICE_LABELS } from "../../labels";
import { estimateKitchen } from "../../price";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { Layout3d } from "../layout-3d";
import { KitchenPlan } from "../plan/kitchen-plan";
import { priceText } from "../price-text";
import { Card, Choices, FieldLabel, StepButtons, StepLayout, Swatch } from "../wizard-ui";

const QUICK_FRONTS = ["walnut", "white", "anthracite", "sage"];
const QUICK_WORKTOPS = ["marvel", "oak", "beton"];

export function FittedStep() {
  const { project, pricing } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const fillers = useLayoutEditor((s) => s.fillers);
  const fitted = useKitchenWizard((s) => s.fitted);
  const [show3d, setShow3d] = useState(false);
  const [failed, setFailed] = useState(false);
  const ctx = useMemo(() => room && roomContext(room), [room]);
  const estimate = useMemo(() => (layout && pricing ? estimateKitchen(layout, pricing) : null), [layout, pricing]);
  if (!room || !layout || !ctx) return null;

  const template = fitted && templateById(fitted.templateId);
  const changes = template ? fitted.changes : [];
  const summary = kitchenSummary(layout);
  const finishes = currentFinishes(layout);
  const highlight = new Set(changes.flatMap((c) => c.itemIds));
  const disabled = !project.canEdit;

  const set = (patch: Partial<KitchenFinishes>) => void applyLayout(applyFinishes(layout, patch));

  const revert = (change: FitChange) => {
    if (!template || !change.revert) return;
    const keep = (changes: FitChange[]) => useKitchenWizard.getState().patch({ fitted: { templateId: template.id, changes } });
    if (change.revert.kind === "sink") {
      const fit = fitTemplateToRoom({ ...template, ...keptFinishes(layout) }, room, { ignoreWater: true, current: layout, fillers });
      const ok = fit.ok && applyLayout(fit.layout);
      setFailed(!ok);
      if (fit.ok && ok) keep(fit.changes.filter((c) => c.id !== "sink"));
      return;
    }
    const action = change.revert.kind === "width" ? ({ type: "resize", id: change.revert.itemId, widthMm: change.revert.widthMm } as const) : ({ type: "remove", id: change.revert.itemId } as const);
    const result = editKitchen(ctx, layout, action, undefined, fillers);
    const ok = result !== null && applyLayout(result.layout);
    setFailed(!ok);
    if (ok) keep(changes.filter((c) => c.id !== change.id));
  };

  return (
    <StepLayout
      side="right"
      panel={
        <>
          <div>
            <h2 className="text-lg font-semibold">{L.changed}</h2>
            {!template ? (
              <p className="mt-1 text-sm text-muted-foreground">{L.noResult}</p>
            ) : changes.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">{L.unchanged}</p>
            ) : (
              <ul className="divide-y">
                {changes.map((c) => (
                  <li key={c.id} className="flex items-start gap-2.5 py-2.5">
                    <span aria-hidden className="mt-0.5 size-4.5 shrink-0 rounded border-2 border-attention bg-attention-soft" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-semibold">{c.title}</span>
                      <span className="block text-muted-foreground">{c.reason}</span>
                    </span>
                    {c.revert && !disabled && (
                      <button type="button" onClick={() => revert(c)} className="min-h-11 text-[13px] font-semibold text-primary">
                        {L.revert}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {failed && (
              <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-[13px] text-attention-foreground">
                {L.revertFailed}
              </p>
            )}
          </div>
          <h2 className="text-lg font-semibold">{L.quick}</h2>
          <div>
            <FieldLabel>{KITCHEN_LABELS.fronts}</FieldLabel>
            <Choices label={KITCHEN_LABELS.fronts} value={finishes.fronts} disabled={disabled} onChange={(fronts) => set({ fronts })} options={FRONT_FINISHES.filter((f) => QUICK_FRONTS.includes(f.id)).map((f) => ({ value: f.id, label: <><Swatch color={f.color} />{f.label}</> }))} />
          </div>
          <div>
            <FieldLabel>{KITCHEN_LABELS.worktop}</FieldLabel>
            <Choices label={KITCHEN_LABELS.worktop} value={finishes.worktop} disabled={disabled} onChange={(worktop) => set({ worktop })} options={WORKTOP_FINISHES.filter((f) => QUICK_WORKTOPS.includes(f.id)).map((f) => ({ value: f.id, label: <><Swatch color={f.color} />{f.label}</> }))} />
          </div>
          <div>
            <FieldLabel>{L.handles}</FieldLabel>
            <Choices label={L.handles} value={finishes.handle} disabled={disabled} onChange={(handle) => set({ handle })} options={HANDLE_FINISHES.map((f) => ({ value: f.id, label: <><Swatch color={f.color} />{f.label}</> }))} />
          </div>
          {estimate && project.isAdmin && !pricing?.manual && (
            <p role="status" className="rounded-lg bg-surface-2/60 px-3 py-2.5 text-sm">
              <span className="block text-[13px] text-muted-foreground">{PRICE_LABELS.title}</span>
              <strong>{priceText(estimate)}</strong>
            </p>
          )}
          <StepButtons back="gatshme" backLabel={L.others} next="rregullo" nextLabel={L.next} />
        </>
      }
    >
      <Card>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{template?.name ?? L.own}</h1>
            {template && <p className="text-[13px] text-muted-foreground">{L.hint}</p>}
          </div>
          <button type="button" aria-pressed={show3d} onClick={() => setShow3d(!show3d)} className={designButton("secondary")}>
            {show3d ? L.plan : L.view3d}
          </button>
        </div>
        {show3d ? <Layout3d /> : <KitchenPlan room={room} layout={layout} wallLabels highlight={highlight} className="max-h-[68vh]" />}
        <p className="mt-3 text-[13px] text-muted-foreground">{L.strip(summary.worktopM, summary.base + summary.tall, summary.uppers)}</p>
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span aria-hidden className="inline-block w-5 border-t-2 border-dashed border-primary" />
          {L.legend}
        </p>
      </Card>
    </StepLayout>
  );
}
