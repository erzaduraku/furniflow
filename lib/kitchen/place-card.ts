import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import type { KitchenGroup } from "./components/groups";
import { editKitchen, type KitchenEdit } from "./edit";
import { LIBRARY_LABELS as L } from "./labels";
import { isDishwasher, itemLevel, type KitchenItem } from "./library-item";
import { withClearWorktops } from "./on-worktop";
import { placeGroup, placeSaved, type Placed } from "./place-group";
import { dropPlace, placeItem, placeObject, wallKeys, type PlaceOptions } from "./places";
import { whyRefused } from "./refusals";
import { pointAt } from "./run-frame";
import { savedParts, type SavedComponent } from "./saved-components";
import { kitchenRuns } from "./units";

/** What one card of "Shto" puts into the kitchen. */
export type LibraryCard =
  | { kind: "item"; name: string; item: KitchenItem }
  | { kind: "group"; name: string; group: KitchenGroup }
  | { kind: "object"; name: string; catalogId: string }
  | { kind: "saved"; name: string; saved: SavedComponent };

/** The single cabinet of a saved component goes in like any other card. */
const itemOf = (card: LibraryCard): KitchenItem | null => {
  if (card.kind === "item") return card.item;
  const parts = card.kind === "saved" ? savedParts(card.saved.items) : [];
  return parts.length === 1 ? parts[0].item : null;
};

/** Into the first place that fits. */
export function placeCard(ctx: RoomContext, layout: LayoutDocument, card: LibraryCard, options: PlaceOptions): Placed | { reason: string } {
  if (card.kind === "object") return placeCleared(ctx, layout, card, options);
  return withClearWorktops<Placed | { reason: string }>(ctx, layout, (clear) => placeCleared(ctx, clear, card, options), (placed) => ("reason" in placed ? null : placed.layout), (placed, next) => ({ ...placed, layout: next }));
}

function placeCleared(ctx: RoomContext, layout: LayoutDocument, card: LibraryCard, options: PlaceOptions): Placed | { reason: string } {
  if (card.kind === "group") return placeGroup(ctx, layout, card.group, options);
  const item = itemOf(card);
  if (card.kind === "saved" && !item) return placeSaved(ctx, layout, card.name, savedParts(card.saved.items), options);
  const placed = item ? placeItem(ctx, layout, item, options) : card.kind === "object" ? placeObject(ctx, layout, card.catalogId, options) : null;
  if (placed) return { layout: placed.layout, ids: placed.selectId ? [placed.selectId] : [], dropped: [] };
  if (item && isDishwasher(item) && !kitchenRuns(ctx, layout).some((r) => r.level === "base")) return { reason: L.needsCabinet };
  return { reason: item && itemLevel(item) === "second" ? L.needsUppers : L.noRoom(card.name) };
}

/** Let go over the wall (or island) with this row key, `atMm` from its left end. */
export function dropCard(ctx: RoomContext, layout: LayoutDocument, card: LibraryCard, runKey: string, atMm: number, { makeId, rules }: Pick<PlaceOptions, "makeId" | "rules">): Placed | { reason: string } {
  const frame = kitchenRuns(ctx, layout).find((r) => r.key === runKey)?.frame ?? wallKeys(ctx).find((w) => w.key === runKey)?.frame;
  const item = itemOf(card);
  if (!frame || !item) return placeCard(ctx, layout, card, { makeId, rules, prefer: frame ? (frame.wallId ?? "island") : null, nearMm: atMm, ...(frame ? { near: pointAt(frame, atMm) } : {}) });
  const edit: KitchenEdit = { type: "insert", runKey, s: dropPlace(ctx, layout, { key: runKey, frame }, item, atMm, rules), item };
  const result = editKitchen(ctx, layout, edit, makeId, rules);
  return result ? { layout: result.layout, ids: result.selectId ? [result.selectId] : [], dropped: [] } : { reason: whyRefused(ctx, layout, edit) };
}
