"use client";

import { useState, type ReactNode } from "react";

import { componentName, type KitchenComponent } from "@/lib/kitchen/components";
import type { LibraryCard } from "@/lib/kitchen/place-card";

import { carryCard, wasCarried } from "../../../editor/carry";
import { addCard, itemCard } from "../../../editor/library";
import { ADD_LABELS as L } from "../../../labels";
import { CardPicture } from "./pictures";

type CardProps = { card: LibraryCard; name?: string; note?: string; /** The wall looked at now. */ view: string | null; onAdded: () => void; children?: ReactNode };

/** A click adds it to the first place that fits; a drag takes it to the wall. */
export function CardBox({ card, name = card.name, note, view, onAdded, children }: CardProps) {
  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-line-strong bg-card hover:border-primary">
      <button
        type="button"
        aria-label={L.insert(card.name)}
        title={note}
        onPointerDown={(e) => carryCard(e, card, onAdded)}
        onClick={() => !wasCarried() && addCard(card, view) && onAdded()}
        className="flex flex-1 cursor-grab flex-col gap-1.5 p-2 text-left outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-inset"
      >
        <span className="flex h-20 w-full items-center justify-center overflow-hidden rounded bg-white p-1">
          <CardPicture card={card} />
        </span>
        <span className="text-[13px] leading-tight font-medium">{name}</span>
      </button>
      {children}
    </li>
  );
}

/** One kind of cabinet with its widths. */
export function ComponentCard({ component, heightMm, ...rest }: { component: KitchenComponent; heightMm?: number } & Omit<CardProps, "card" | "name" | "note" | "children">) {
  const { widths } = component;
  const [width, setWidth] = useState(widths.includes(600) ? 600 : widths[Math.floor((widths.length - 1) / 2)]);
  const card = itemCard(component.id, width, heightMm);
  if (!card) return null;
  return (
    <CardBox card={card} name={widths.length > 1 ? component.name : componentName(component, width)} note={component.note} {...rest}>
      {widths.length > 1 && (
        <div role="group" aria-label={L.widths(component.name)} className="flex flex-wrap border-t">
          {widths.map((w) => (
            <button key={w} type="button" aria-pressed={w === width} onClick={() => setWidth(w)} className="min-h-11 min-w-11 flex-1 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-inset aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-primary">
              {w / 10}
            </button>
          ))}
        </div>
      )}
    </CardBox>
  );
}
