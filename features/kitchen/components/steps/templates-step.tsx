"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Chip, designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { roomBounds } from "@/features/rooms/calculations/geometry";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { kitchenSummary } from "@/lib/kitchen/summary";
import { wallLetter } from "@/lib/kitchen/room-shapes";
import { KITCHEN_TEMPLATES } from "@/lib/templates";
import type { KitchenShape } from "@/lib/templates/types";
import { cn } from "@/lib/utils";

import { applyLayout } from "../../apply";
import { TEMPLATE_LABELS as L } from "../../labels";
import { estimateKitchen } from "../../price";
import { useKitchenWizard } from "../../store";
import { useWizard } from "../kitchen-wizard";
import { KitchenPlan } from "../plan/kitchen-plan";
import { priceText } from "../price-text";

export function TemplatesStep() {
  const { project, pricing, go } = useWizard();
  const room = useRoomEditor((s) => s.doc);
  const layout = useLayoutEditor((s) => s.doc);
  const [filter, setFilter] = useState<KitchenShape | "all">("all");
  const fillers = useLayoutEditor((s) => s.fillers);
  const chosen = useKitchenWizard((s) => s.fitted?.templateId);
  const hasLayout = layout !== null;
  // Fitted to the room as it is; what already stands there does not change which templates fit.
  const cards = useMemo(() => {
    if (!room || !hasLayout) return [];
    const current = useLayoutEditor.getState().doc ?? undefined;
    return KITCHEN_TEMPLATES.map((template) => {
      const fit = fitTemplateToRoom(template, room, { current, fillers });
      return { template, fit, units: fit.ok ? kitchenSummary(fit.layout) : null, estimate: fit.ok && pricing ? estimateKitchen(fit.layout, pricing) : null };
    });
  }, [room, hasLayout, pricing, fillers]);
  if (!room || !layout) return null;

  const bounds = roomBounds(room.walls);
  const where = (type: "window" | "door") => {
    const opening = room.openings.find((o) => o.type === type);
    return opening ? L[type](wallLetter(room.walls, opening.wallId)) : null;
  };
  const inner = bounds && room.walls.map((w) => w.start);
  const size = inner ? { w: Math.max(...inner.map((p) => p.x)) - Math.min(...inner.map((p) => p.x)), d: Math.max(...inner.map((p) => p.y)) - Math.min(...inner.map((p) => p.y)) } : null;
  const shown = cards.filter((c) => filter === "all" || c.template.shape === filter);

  return (
    <main className="flex-1 space-y-4 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{L.title}</h1>
          <p className="text-sm text-muted-foreground">{[size && L.room(size.w, size.d), where("window"), where("door")].filter(Boolean).join(" · ")}. {L.tried}</p>
        </div>
        <div role="group" aria-label={L.filterNav} className="flex flex-wrap gap-1.5">
          {(["all", "row", "l", "u", "island"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={cn("min-h-11 rounded-lg border border-line-strong bg-card px-4 text-[15px]", filter === value && "border-2 border-primary bg-accent font-semibold text-primary")}>
              {L.filters[value]}
            </button>
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
        {shown.map(({ template, fit, units, estimate }) => (
          <li key={template.id} className={cn("flex flex-col overflow-hidden rounded-xl border bg-card", !fit.ok && "opacity-70", template.id === chosen && "border-2 border-primary")}>
            <div className="flex aspect-[16/10] items-center justify-center bg-surface-2/60 p-2">
              {fit.ok && <KitchenPlan room={room} layout={fit.layout} compact className="h-full" />}
              {!fit.ok && <KitchenPlan room={room} layout={{ ...layout, cabinets: [], countertops: [], objects: [] }} compact className="h-full" />}
            </div>
            <div className="flex flex-1 flex-col items-start gap-2 p-4">
              <h2 className="font-semibold">{template.name}</h2>
              <p className="text-[13px] text-muted-foreground">{[units && L.units(units.base + units.tall, units.uppers), template.detail].filter(Boolean).join(" · ")}</p>
              <Chip tone={!fit.ok ? "attention" : fit.exact ? "success" : "info"} className={cn("whitespace-normal", fit.ok && !fit.exact && "bg-accent text-primary")}>
                {fit.ok ? <Check aria-hidden className="size-3.5" /> : <X aria-hidden className="size-3.5" />}
                {fit.ok ? fit.badge : fit.reason}
              </Chip>
              {estimate && project.isAdmin && !pricing?.manual && <p className="text-[13px] font-semibold">{priceText(estimate)}</p>}
              <button
                type="button"
                disabled={!fit.ok || !project.canEdit}
                onClick={() => {
                  if (!fit.ok || !applyLayout(fit.layout)) return;
                  useKitchenWizard.getState().patch({ shape: template.shape, fitted: { templateId: template.id, changes: fit.changes }, finishes: {} });
                  go("pershtate");
                }}
                className={designButton(fit.ok ? "primary" : "secondary", "mt-auto")}
              >
                {fit.ok ? L.use : L.noFit}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <ol className="flex flex-wrap gap-x-5 gap-y-2">
          {L.steps.map((step, i) => (
            <li key={step} className="flex items-center gap-2 text-sm">
              <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => go("kuzhina")} className="min-h-11 text-sm font-semibold text-primary underline">
          {L.manual}
        </button>
      </div>
    </main>
  );
}
