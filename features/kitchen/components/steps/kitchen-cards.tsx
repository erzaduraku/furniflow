"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";

import { Chip } from "@/components/layout/design";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { RoomDocument } from "@/features/rooms/types";
import type { FillerRules } from "@/lib/kitchen/filler-rules";
import { FRONT_FINISHES, WORKTOP_FINISHES } from "@/lib/kitchen/finishes";
import type { Pins } from "@/lib/kitchen/wall-sets";
import { KITCHEN_TEMPLATES } from "@/lib/templates";
import type { KitchenLook, KitchenShape, KitchenTemplate } from "@/lib/templates/types";
import { cn } from "@/lib/utils";

import { KITCHEN_LABELS as L } from "../../labels";
import { KitchenPlan } from "../plan/kitchen-plan";
import { Card, Choices, Swatch } from "../wizard-ui";
import { useCardFits } from "./use-card-fits";

export type ShapeFilter = KitchenShape | "all";

const LOOKS = ["all", "light", "wood", "dark", "color", "two"] as const satisfies readonly (KitchenLook | "all")[];

const coloursOf = ({ fronts, accent, worktop }: KitchenTemplate) => [
  ...[fronts, ...(accent ? [accent.fronts] : [])].map((id) => FRONT_FINISHES.find((f) => f.id === id)!),
  WORKTOP_FINISHES.find((f) => f.id === worktop)!,
];

type Props = {
  room: RoomDocument;
  layout: LayoutDocument;
  fillers: FillerRules;
  pins: Pins;
  filter: ShapeFilter;
  selectedId: string | null;
  disabled: boolean;
  onFilter: (filter: ShapeFilter, look: KitchenLook | "all") => void;
  onPick: (template: KitchenTemplate) => void;
};

/** Where every kitchen starts: a shape or one of the ready-made kitchens, each tried in this room. */
export function KitchenCards({ room, layout, fillers, pins, filter, selectedId, disabled, onFilter, onPick }: Props) {
  const [look, setLook] = useState<KitchenLook | "all">("all");
  const { fits, busy } = useCardFits(room, layout, fillers, pins);
  const shown = KITCHEN_TEMPLATES.filter((t) => (filter === "all" || t.shape === filter) && (look === "all" || t.looks.includes(look)));
  // What fits comes first; the others stay below with the reason.
  const cards = [...shown].sort((a, b) => Number(fits?.get(b.id)?.ok ?? false) - Number(fits?.get(a.id)?.ok ?? false));
  const xs = room.walls.map((w) => w.start.x);
  const ys = room.walls.map((w) => w.start.y);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{L.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L.hint(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))}</p>
        </div>
        <div className="space-y-2">
          <Choices label={L.shape} value={filter} onChange={(next) => onFilter(next, look)} options={(["all", "row", "l", "u", "island"] as const).map((value) => ({ value, label: L.shapes[value] }))} />
          <Choices label={L.look} value={look} onChange={setLook} options={LOOKS.map((value) => ({ value, label: L.looks[value] }))} />
        </div>
      </div>
      {cards.length === 0 && <p className="text-sm text-muted-foreground">{L.noCards}</p>}
      <ul aria-label={L.cards} aria-busy={busy} className="grid gap-3 sm:grid-cols-2 max-h-[70vh] overflow-y-auto pr-1 lg:max-h-[420px] xl:grid-cols-4">
        {cards.map((template) => {
          const fit = fits?.get(template.id);
          const selected = template.id === selectedId;
          return (
            <li key={template.id}>
              <button
                type="button"
                aria-pressed={selected}
                disabled={disabled || busy || !fit?.ok}
                onClick={() => onPick(template)}
                className={cn("flex h-full w-full items-center gap-3 rounded-lg border-2 border-border bg-card p-2.5 text-left hover:border-primary disabled:hover:border-border", selected && "border-primary bg-accent disabled:hover:border-primary", fit && !fit.ok && "opacity-70")}
              >
                <span aria-hidden className="flex h-20 w-24 shrink-0 items-center justify-center rounded-md bg-surface-2/60 p-1">
                  <KitchenPlan room={room} layout={fit?.ok ? fit.layout : { ...layout, cabinets: [], countertops: [], objects: [] }} compact className="h-full" />
                </span>
                <span className="flex min-w-0 flex-col items-start gap-1.5">
                  <span className="text-[15px] leading-snug font-semibold">{template.name}</span>
                  <span className="text-[13px] text-muted-foreground">{template.detail}</span>
                  <span aria-hidden className="flex gap-1">
                    {coloursOf(template).map((c, i) => (
                      <Swatch key={i} color={c.color} />
                    ))}
                  </span>
                  {fit ? (
                    <Chip tone={!fit.ok ? "attention" : fit.exact ? "success" : "info"} className={cn("whitespace-normal", fit.ok && !fit.exact && "bg-accent text-primary")}>
                      {fit.ok ? <Check aria-hidden className="size-3.5 shrink-0" /> : <X aria-hidden className="size-3.5 shrink-0" />}
                      {fit.ok ? fit.badge : fit.reason}
                    </Chip>
                  ) : (
                    <Chip tone="info">{L.trying}</Chip>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
