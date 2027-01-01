import { create } from "zustand";

import { getCatalogObject } from "@/features/furniture/objects/catalog";
import { componentName, findComponent } from "@/lib/kitchen/components";
import { KITCHEN_GROUPS } from "@/lib/kitchen/components/groups";
import { DISHWASHER_ID, DISHWASHER_WIDTH_MM } from "@/lib/kitchen/fittings";
import { LIBRARY_LABELS } from "@/lib/kitchen/labels";
import { placeCard, type LibraryCard } from "@/lib/kitchen/place-card";
import type { Placed } from "@/lib/kitchen/place-group";
import type { SavedComponent } from "@/lib/kitchen/saved-components";

import { ADD_LABELS as L } from "../labels";
import { change, type Change } from "./actions";

/** What the cards of "Shto" do, and which ones were used last. */

const RECENT_KEY = "kitchen:library:recent";
const RECENT_MAX = 6;

const readRecent = (): string[] => {
  try {
    const keys: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(keys) ? keys.filter((k): k is string => typeof k === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
};

type LibraryState = {
  /** "Të miat" of the firm; null when they could not be read. */
  own: SavedComponent[] | null;
  /** Keys of the last cards, newest first; null until the panel was opened. */
  recent: string[] | null;
};
export const useLibrary = create<LibraryState>()(() => ({ own: null, recent: null }));

export const loadRecent = () => useLibrary.getState().recent === null && useLibrary.setState({ recent: readRecent() });

const keyOf = (card: LibraryCard): string | null => {
  if (card.kind === "group") return `group:${card.group.id}`;
  if (card.kind === "object") return `object:${card.catalogId}`;
  if (card.kind === "saved") return `saved:${card.saved.id}`;
  return "componentId" in card.item ? `item:${card.item.componentId}:${card.item.widthMm}` : null;
};

export const itemCard = (componentId: string, widthMm: number, heightMm?: number): LibraryCard | null => {
  if (componentId === DISHWASHER_ID) return { kind: "item", name: L.dishwasher, item: { componentId, widthMm: DISHWASHER_WIDTH_MM } };
  const component = findComponent(componentId);
  return component?.widths.includes(widthMm) ? { kind: "item", name: componentName(component, widthMm), item: { componentId, widthMm, heightMm } } : null;
};

/** The card a stored key stands for; null when it is gone. */
export function cardOf(key: string, own: readonly SavedComponent[] | null): LibraryCard | null {
  const [kind, id, width] = key.split(":");
  if (kind === "item") return itemCard(id, Number(width));
  const group = kind === "group" && KITCHEN_GROUPS.find((g) => g.id === id);
  if (group) return { kind, name: group.name, group };
  const object = kind === "object" && getCatalogObject(id);
  if (object) return { kind, name: object.name, catalogId: id };
  const saved = kind === "saved" && own?.find((c) => c.id === id);
  return saved ? { kind, name: saved.name, saved } : null;
}

function remember(card: LibraryCard) {
  const key = keyOf(card);
  if (!key) return;
  const recent = [key, ...(useLibrary.getState().recent ?? readRecent()).filter((k) => k !== key)].slice(0, RECENT_MAX);
  useLibrary.setState({ recent });
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // Storage blocked: the list lasts until the page is left.
  }
}

const asChange = (card: LibraryCard, placed: Placed | { reason: string }): Change =>
  "reason" in placed ? placed : { layout: placed.layout, ids: placed.ids, info: [L.added(card.name), ...(placed.dropped.length ? [LIBRARY_LABELS.dropped(placed.dropped)] : [])].join(" ") };

/** One undo step, whatever the card holds. */
export function keepCard(card: LibraryCard, place: (now: Parameters<Parameters<typeof change>[0]>[0]) => Placed | { reason: string }): boolean {
  const done = change((now) => asChange(card, place(now)));
  if (done) remember(card);
  return done;
}

/** A click on a card: the first place that fits, on the wall in view when there is one. */
export const addCard = (card: LibraryCard, prefer: string | null) =>
  keepCard(card, ({ ctx, layout, fillers }) => placeCard(ctx, layout, card, { makeId: () => crypto.randomUUID(), rules: fillers, prefer }));
