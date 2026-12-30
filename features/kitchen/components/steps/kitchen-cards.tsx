"use client";

import { Check, X } from "lucide-react";
import { useMemo } from "react";

import { Chip } from "@/components/layout/design";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { RoomDocument } from "@/features/rooms/types";
import { chooseKitchen } from "@/lib/kitchen/choose";
import type { FillerRules } from "@/lib/kitchen/filler-rules";
import type { Pins } from "@/lib/kitchen/wall-sets";
import { KITCHEN_TEMPLATES } from "@/lib/templates";
import type { KitchenShape, KitchenTemplate } from "@/lib/templates/types";
import { cn } from "@/lib/utils";

import { KITCHEN_LABELS as L } from "../../labels";
import { KitchenPlan } from "../plan/kitchen-plan";
import { Card, Choices } from "../wizard-ui";

export type ShapeFilter = KitchenShape | "all";

type Props = {
  room: RoomDocument;
  layout: LayoutDocument;
  fillers: FillerRules;
  pins: Pins;
  filter: ShapeFilter;
  selectedId: string | null;
  disabled: boolean;
  onFilter: (filter: ShapeFilter) => void;
  onPick: (template: KitchenTemplate) => void;
};

/** Where every kitchen starts: a shape or one of the ready-made kitchens, each tried in this room. */
export function KitchenCards({ room, layout, fillers, pins, filter, selectedId, disabled, onFilter, onPick }: Props) {
  // The finishes do not change what fits, so the badges leave them out.
  const cards = useMemo(() => KITCHEN_TEMPLATES.map((template) => ({ template, fit: chooseKitchen(room, { template, pins, finishes: {}, current: layout, fillers }).fit })), [room, layout, fillers, pins]);
  const xs = room.walls.map((w) => w.start.x);
  const ys = room.walls.map((w) => w.start.y);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{L.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L.hint(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))}</p>
        </div>
        <Choices label={L.shape} value={filter} onChange={onFilter} options={(["all", "row", "l", "u", "island"] as const).map((value) => ({ value, label: L.shapes[value] }))} />
      </div>
      <ul aria-label={L.cards} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards
          .filter(({ template }) => filter === "all" || template.shape === filter)
          .map(({ template, fit }) => {
            const selected = template.id === selectedId;
            return (
              <li key={template.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled || !fit.ok}
                  onClick={() => onPick(template)}
                  className={cn("flex h-full w-full items-center gap-3 rounded-lg border-2 border-border bg-card p-2.5 text-left hover:border-primary disabled:hover:border-border", selected && "border-primary bg-accent disabled:hover:border-primary", !fit.ok && "opacity-70")}
                >
                  <span aria-hidden className="flex h-20 w-24 shrink-0 items-center justify-center rounded-md bg-surface-2/60 p-1">
                    <KitchenPlan room={room} layout={fit.ok ? fit.layout : { ...layout, cabinets: [], countertops: [], objects: [] }} compact className="h-full" />
                  </span>
                  <span className="flex min-w-0 flex-col items-start gap-1.5">
                    <span className="text-[15px] leading-snug font-semibold">{template.name}</span>
                    <Chip tone={!fit.ok ? "attention" : fit.exact ? "success" : "info"} className={cn("whitespace-normal", fit.ok && !fit.exact && "bg-accent text-primary")}>
                      {fit.ok ? <Check aria-hidden className="size-3.5 shrink-0" /> : <X aria-hidden className="size-3.5 shrink-0" />}
                      {fit.ok ? fit.badge : fit.reason}
                    </Chip>
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
    </Card>
  );
}
