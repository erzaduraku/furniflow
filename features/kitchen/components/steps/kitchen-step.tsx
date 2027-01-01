"use client";

import { useMemo, useState } from "react";

import { designButton } from "@/components/layout/design";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext, validateLayout } from "@/features/furniture/layout/collision";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { currentFinishes, FRONT_FINISHES, HANDLE_FINISHES, WORKTOP_FINISHES } from "@/lib/kitchen/finishes";
import { wallName, wallsByName } from "@/lib/kitchen/room-shapes";
import { kitchenSummary } from "@/lib/kitchen/summary";
import { templateById } from "@/lib/templates";
import type { KitchenLook } from "@/lib/templates/types";

import { KITCHEN_LABELS as L, PRICE_LABELS } from "../../labels";
import { estimateKitchen } from "../../price";
import { shownRecord } from "../../record";
import { pickKitchen, pickShape, pinWall, revertChange, setFinish, type StepResult } from "../../step-actions";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { Layout3d } from "../layout-3d";
import { KitchenPlan } from "../plan/kitchen-plan";
import { priceText } from "../price-text";
import { Card, Choices, FieldLabel, ProLink, StepButtons, StepLayout, Swatch } from "../wizard-ui";
import { KitchenCards, type ShapeFilter } from "./kitchen-cards";
import { KitchenChanges } from "./kitchen-changes";

type Action = (confirmed: boolean) => StepResult;

const swatches = <T extends string>(finishes: readonly { id: T; label: string; color: string }[]) => finishes.map((f) => ({ value: f.id, label: <><Swatch color={f.color} />{f.label}</> }));

export function KitchenStep() {
  const { project, pricing } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const fillers = useLayoutEditor((s) => s.fillers);
  const canUndo = useLayoutEditor((s) => s.past.length > 0);
  const record = useKitchenWizard((s) => s.record);
  const [filter, setFilter] = useState<ShapeFilter>("all");
  const [show3d, setShow3d] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ action: Action; body: string } | null>(null);
  const estimate = useMemo(() => (layout && layout.cabinets.length > 0 && pricing ? estimateKitchen(layout, pricing) : null), [layout, pricing]);
  if (!room || !layout) return null;

  const filled = layout.cabinets.length > 0;
  const { templateId, changes } = shownRecord(layout, record);
  const template = templateId ? templateById(templateId) : null;
  const summary = kitchenSummary(layout);
  const finishes = filled ? currentFinishes(layout) : { fronts: null, worktop: null, handle: null, ...record.finishes };
  const disabled = !project.canEdit;

  const run = (action: Action, confirmed = false) => {
    const result = action(confirmed);
    setAsking(result.status === "confirm" ? { action, body: result.body ?? L.replaceBody } : null);
    setMessage(result.status === "failed" ? result.reason : result.status === "done" ? (result.note ?? null) : null);
  };
  const chooseFilter = (next: ShapeFilter, look: KitchenLook | "all") => {
    setFilter(next);
    setMessage(null);
    if (next === "all" || disabled) return;
    // The kitchen of that shape already stands here: only the cards are filtered, unless the room has changed under it.
    if (next === template?.shape && validateLayout(roomContext(room), layout).length === 0) return;
    run((confirmed) => pickShape(next, confirmed, look));
  };

  return (
    <StepLayout
      side="right"
      top={<KitchenCards room={room} layout={layout} fillers={fillers} pins={record.pins} filter={filter} selectedId={templateId} disabled={disabled} onFilter={chooseFilter} onPick={(t) => run((confirmed) => pickKitchen(t, confirmed))} />}
      panel={
        <>
          <h2 className="text-lg font-semibold">{L.quick}</h2>
          <div>
            <FieldLabel>{L.pins}</FieldLabel>
            <div className="divide-y rounded-lg border">
              {(["sink", "hob", "fridge"] as const).map((role) => (
                <label key={role} className="flex min-h-11 items-center justify-between gap-3 px-3.5">
                  <span className="text-[15px] font-semibold">{L.pin[role]}</span>
                  <select
                    value={record.pins[role] ?? ""}
                    disabled={disabled}
                    onChange={(e) => {
                      const wallId = e.target.value || undefined;
                      run((confirmed) => pinWall(role, wallId, confirmed));
                    }}
                    className="h-11 bg-transparent text-right text-sm text-muted-foreground"
                  >
                    <option value="">{L.auto}</option>
                    {wallsByName(room.walls).map((w) => (
                      <option key={w.id} value={w.id}>
                        {wallName(room.walls, w.id)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
          <div>
            <FieldLabel>{L.fronts}</FieldLabel>
            <Choices label={L.fronts} value={finishes.fronts} disabled={disabled} onChange={(fronts) => run(() => setFinish({ fronts }))} options={swatches(FRONT_FINISHES)} />
          </div>
          <div>
            <FieldLabel>{L.worktop}</FieldLabel>
            <Choices label={L.worktop} value={finishes.worktop} disabled={disabled} onChange={(worktop) => run(() => setFinish({ worktop }))} options={swatches(WORKTOP_FINISHES)} />
          </div>
          <div>
            <FieldLabel>{L.handles}</FieldLabel>
            <Choices label={L.handles} value={finishes.handle} disabled={disabled} onChange={(handle) => run(() => setFinish({ handle }))} options={swatches(HANDLE_FINISHES)} />
          </div>
          {estimate && project.isAdmin && !pricing?.manual && (
            <p role="status" className="rounded-lg bg-surface-2/60 px-3 py-2.5 text-sm">
              <span className="block text-[13px] text-muted-foreground">{PRICE_LABELS.title}</span>
              <strong>{priceText(estimate)}</strong>
            </p>
          )}
          <ProLink roomId={room.id} />
          <StepButtons back="dyer" next="rregullo" nextLabel={L.next} disabled={!filled} />
        </>
      }
    >
      {message && (
        <p role="alert" className="rounded-lg bg-attention-soft px-4 py-2.5 text-sm text-attention-foreground">
          {message}
        </p>
      )}
      <Card>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{template?.name ?? (filled ? L.own : L.none)}</h2>
            {filled && <p className="text-[13px] text-muted-foreground">{L.strip(summary.worktopM, summary.base + summary.tall, summary.uppers)}</p>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={!canUndo || disabled}
              onClick={() => {
                useLayoutEditor.getState().undo();
                setMessage(null);
              }}
              className={designButton("secondary")}
            >
              {L.undo}
            </button>
            {filled && (
              <button type="button" onClick={() => setShow3d(!show3d)} className={designButton("secondary")}>
                {show3d ? L.plan : L.view3d}
              </button>
            )}
          </div>
        </div>
        {show3d && filled ? (
          <Layout3d />
        ) : (
          <KitchenPlan room={room} layout={layout} wallLabels highlight={new Set(changes.flatMap((c) => c.itemIds))} note={filled ? undefined : L.emptyPlan} className="max-h-[60vh]" />
        )}
        {filled && (
          <>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
              {changes.length > 0 && (
                <span className="flex items-center gap-2">
                  <span aria-hidden className="size-3.5 rounded-sm border-2 border-attention bg-attention-soft" />
                  {L.legendChanged}
                </span>
              )}
              <span className="flex items-center gap-2">
                <span aria-hidden className="inline-block w-5 border-t-2 border-dashed border-primary" />
                {L.legendUppers}
              </span>
            </div>
            <KitchenChanges changes={changes} fitted={template !== null} disabled={disabled} onRevert={(change) => run((confirmed) => revertChange(change, confirmed))} />
          </>
        )}
      </Card>
      <AlertDialog open={asking !== null} onOpenChange={(next) => !next && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{L.replaceTitle}</AlertDialogTitle>
            <AlertDialogDescription>{asking?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">{L.cancel}</AlertDialogCancel>
            <Button className="h-11" onClick={() => asking && run(asking.action, true)}>{L.replace}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </StepLayout>
  );
}
