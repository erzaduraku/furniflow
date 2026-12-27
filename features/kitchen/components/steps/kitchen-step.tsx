"use client";

import { Check, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import { designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext } from "@/features/furniture/layout/collision";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { currentFinishes, FRONT_FINISHES, keptFinishes, WORKTOP_FINISHES, type SwatchId, type WorktopId } from "@/lib/kitchen/finishes";
import { wallName, wallsByName } from "@/lib/kitchen/room-shapes";
import { kitchenShape, kitchenSummary } from "@/lib/kitchen/summary";
import type { PinnedRole, Pins } from "@/lib/kitchen/wall-sets";
import { KITCHEN_TEMPLATES } from "@/lib/templates";
import type { KitchenShape } from "@/lib/templates/types";

import { applyLayout } from "../../apply";
import { KITCHEN_LABELS as L } from "../../labels";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { KitchenPlan } from "../plan/kitchen-plan";
import { Card, Choices, FieldLabel, StepButtons, StepLayout, StepTitle, Swatch } from "../wizard-ui";

const FRONTS: readonly SwatchId[] = ["white", "grey", "oak", "sage"];
const WORKTOPS: readonly WorktopId[] = ["oak", "marvel", "anthracite"];

export function KitchenStep() {
  const { project, go } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const fillers = useLayoutEditor((s) => s.fillers);
  const wizard = useKitchenWizard();
  const [failure, setFailure] = useState<string | null>(null);
  const ctx = useMemo(() => room && roomContext(room), [room]);
  if (!room || !layout || !ctx) return null;

  const shape: KitchenShape = wizard.shape ?? (layout.cabinets.length > 0 ? kitchenShape(ctx, layout) : "l");
  const current = currentFinishes(layout);
  const fronts = wizard.finishes.fronts ?? current.fronts ?? "white";
  const worktop = wizard.finishes.worktop ?? current.worktop ?? "oak";
  const filled = layout.cabinets.length > 0;
  const summary = filled ? kitchenSummary(layout) : null;
  const disabled = !project.canEdit;

  const fill = () => {
    const template = KITCHEN_TEMPLATES.find((t) => t.shape === shape)!;
    // A wall that a new room shape removed cannot hold anything.
    const pins: Pins = Object.fromEntries(Object.entries(wizard.pins).filter(([, id]) => room.walls.some((w) => w.id === id)));
    const fit = fitTemplateToRoom({ ...template, ...keptFinishes(layout), fronts, worktop }, room, { pins, current: layout, fillers });
    if (!fit.ok) {
      setFailure(fit.reason);
      return;
    }
    setFailure(applyLayout(fit.layout) ? null : L.emptyPlan);
    useKitchenWizard.getState().patch({ fitted: null, finishes: {} });
  };
  const parts = summary && [
    L.sum.base(summary.base + summary.tall),
    L.sum.uppers(summary.uppers),
    summary.hood ? L.sum.hood : null,
    summary.fillers ? L.sum.fillers(summary.fillers) : null,
    L.sum.worktop(summary.worktopM),
  ];

  return (
    <StepLayout
      panel={
        <>
          <StepTitle title={L.title} hint={L.hint} />
          <button type="button" onClick={() => go("gatshme")} className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-accent px-3.5 py-3 text-left text-primary">
            <span>
              <span className="block text-[15px] font-semibold">{L.faster}</span>
              <span className="block text-[13px] text-ink-2">{L.fasterHint(KITCHEN_TEMPLATES.length)}</span>
            </span>
            <span aria-hidden>→</span>
          </button>
          <div>
            <FieldLabel>{L.shape}</FieldLabel>
            <Choices
              label={L.shape}
              value={shape}
              disabled={disabled}
              onChange={(value) => useKitchenWizard.getState().patch({ shape: value })}
              options={(["row", "l", "u", "island"] as const).map((value) => ({ value, label: L.shapes[value] }))}
              itemClassName="flex-1"
            />
          </div>
          <div>
            <FieldLabel>{L.pins}</FieldLabel>
            <div className="divide-y rounded-lg border">
              {(["sink", "hob", "fridge"] as const).map((role: PinnedRole) => (
                <label key={role} className="flex min-h-11 items-center justify-between gap-3 px-3.5">
                  <span className="text-[15px] font-semibold">{L.pin[role]}</span>
                  <select
                    value={wizard.pins[role] ?? ""}
                    disabled={disabled}
                    onChange={(e) => useKitchenWizard.getState().patch({ pins: { ...wizard.pins, [role]: e.target.value || undefined } })}
                    className="h-11 bg-transparent text-right text-[13px] text-muted-foreground"
                  >
                    <option value="">{role === "sink" ? L.autoWater : L.auto}</option>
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>{L.fronts}</FieldLabel>
              <Choices
                label={L.fronts}
                value={fronts}
                disabled={disabled}
                onChange={(value) => useKitchenWizard.getState().patch({ finishes: { ...wizard.finishes, fronts: value } })}
                options={FRONTS.map((id) => FRONT_FINISHES.find((f) => f.id === id)!).map((f) => ({ value: f.id, title: f.label, label: <><Swatch color={f.color} className="size-6" /><span className="sr-only">{f.label}</span></> }))}
                itemClassName="size-11 rounded-full px-0"
                className="gap-1.5"
              />
            </div>
            <div>
              <FieldLabel>{L.worktop}</FieldLabel>
              <Choices
                label={L.worktop}
                value={worktop}
                disabled={disabled}
                onChange={(value) => useKitchenWizard.getState().patch({ finishes: { ...wizard.finishes, worktop: value } })}
                options={WORKTOPS.map((id) => WORKTOP_FINISHES.find((f) => f.id === id)!).map((f) => ({ value: f.id, title: f.label, label: <><Swatch color={f.color} className="size-6" /><span className="sr-only">{f.label}</span></> }))}
                itemClassName="size-11 rounded-full px-0"
                className="gap-1.5"
              />
            </div>
          </div>
          <button type="button" onClick={fill} disabled={disabled} className={designButton("primary", "h-13 gap-2")}>
            <Sparkles aria-hidden className="size-4" />
            {L.fill}
          </button>
          {failure && (
            <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-[13px] text-attention-foreground">
              {failure}
            </p>
          )}
          <StepButtons back="dyer" next="rregullo" nextLabel={L.next} disabled={!filled} />
        </>
      }
    >
      <Card>
        {parts && (
          <p role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm text-primary">
            <Check aria-hidden className="size-4" />
            <strong>{L.sum.filled}</strong>
            {parts.filter(Boolean).join(" · ")}
          </p>
        )}
        <KitchenPlan room={room} layout={layout} onSelect={filled ? () => go("rregullo") : undefined} note={filled ? L.planHint : L.emptyPlan} className="max-h-[68vh]" />
      </Card>
    </StepLayout>
  );
}
