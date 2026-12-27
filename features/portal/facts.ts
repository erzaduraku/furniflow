import { roomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { MaterialCatalog } from "@/features/furniture/materials/catalog";
import type { RoomDocument } from "@/features/rooms/types";
import { TERMS } from "@/lib/i18n/terms";
import { kitchenLook } from "@/lib/kitchen/look";
import { kitchenShape } from "@/lib/kitchen/summary";
import type { KitchenShape } from "@/lib/templates/types";

/* The kitchen in a few words for the client (pure); never a price of a part, a supplier or a code. */

const SHAPE_TEXT: Record<KitchenShape, string> = {
  row: "Kuzhinë në një rresht",
  l: "Kuzhinë në formë L",
  u: "Kuzhinë në formë U",
  island: "Kuzhinë me ishull",
};

const lower = (text: string) => text.toLocaleLowerCase("sq");

const MATERIAL_LINE = /^(Frontet|Banaku|Doreza|Pa doreza)\b/;
/** Fronts, worktop and handles from the film's cards: they name the firm's own materials, which a client cannot look up. */
export const filmMaterials = (cards: readonly (readonly string[])[]): string[] => [...new Set(cards.flat().filter((line) => MATERIAL_LINE.test(line)))];

/** "Kuzhinë në formë L · frontet Arra, pa doreza · banaku Evora Marvel" */
export function describeKitchen(doc: RoomDocument, layout: LayoutDocument, catalog: MaterialCatalog, film: readonly string[] = []): string {
  if (film.length > 0) return [SHAPE_TEXT[kitchenShape(roomContext(doc), layout)], ...film].join(" · ");
  const look = kitchenLook(layout, catalog);
  const noHandles = look.handle?.style === "gola" || look.handle?.style === "push";
  const parts = [
    SHAPE_TEXT[kitchenShape(roomContext(doc), layout)],
    look.front ? `${lower(TERMS.fronts)} ${look.front}${noHandles ? ", pa doreza" : ""}` : null,
    look.countertop ? `${lower(TERMS.countertop)} ${look.countertop}` : null,
  ];
  return parts.filter((p) => p !== null).join(" · ");
}

const SERVICE = /transport|montim/i;
/** Transport and installation are promised only when the offer names them. */
export const serviceLines = (descriptions: readonly string[]): string[] => [...new Set(descriptions.filter((d) => SERVICE.test(d)))];

/** "Familja Krasniqi" from "Arben Krasniqi"; a firm keeps its own name. */
export function familyName(customer: { name?: string | null; company_name?: string | null }): string | null {
  if (customer.company_name?.trim()) return customer.company_name.trim();
  const last = customer.name?.trim().split(/\s+/).at(-1);
  return last ? `Familja ${last}` : null;
}
