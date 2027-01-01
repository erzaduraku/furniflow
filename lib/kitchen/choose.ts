import type { LayoutDocument } from "@/features/furniture/layout/types";
import type { RoomDocument } from "@/features/rooms/types";
import { KITCHEN_TEMPLATES } from "@/lib/templates";
import type { KitchenShape, KitchenTemplate } from "@/lib/templates/types";

import type { FillerRules } from "./filler-rules";
import type { KitchenFinishes } from "./finishes";
import { fitTemplateToRoom, hasWallHob, type KitchenFit, type KitchenNoFit } from "./fit";
import type { MakeId } from "./fittings";
import type { Pins } from "./wall-sets";

/** The one way a ready-made kitchen is put in a room: the same input for a card, a shape, a wall and the badges. */

export type KitchenInput = {
  template: KitchenTemplate;
  /** Walls chosen by the user. */
  pins: Pins;
  /** Finishes chosen by the user; the template's own are used for the rest. */
  finishes: Partial<KitchenFinishes>;
  /** The layout being replaced. */
  current: LayoutDocument;
  fillers?: FillerRules;
  /** Keep the sink where the template has it. */
  ignoreWater?: boolean;
  makeId?: MakeId;
};

export type KitchenChoice = { fit: KitchenFit | KitchenNoFit; pins: Pins; /** Chosen walls that were given up. */ droppedPins: false | "hob" | "all" };

/** A wall that a new room shape removed cannot hold anything. */
export const validPins = (room: RoomDocument, pins: Pins): Pins => Object.fromEntries(Object.entries(pins).filter(([, id]) => room.walls.some((w) => w.id === id)));

export function fitKitchen(room: RoomDocument, { template, pins, finishes, ...options }: KitchenInput): KitchenFit | KitchenNoFit {
  // A colour chosen for the fronts is for the whole kitchen.
  return fitTemplateToRoom({ ...template, ...finishes, accent: finishes.fronts ? undefined : template.accent }, room, { ...options, pins: validPins(room, pins) });
}

/** Another kitchen: the chosen walls are kept when it fits with them, else given up when it fits without them. */
export function chooseKitchen(room: RoomDocument, input: KitchenInput): KitchenChoice {
  const chosen = validPins(room, input.pins);
  const noHob = Boolean(chosen.hob) && !hasWallHob(input.template);
  const pins = noHob ? validPins(room, { ...chosen, hob: undefined }) : chosen;
  const fit = fitKitchen(room, { ...input, pins });
  if (fit.ok) return { fit, pins, droppedPins: noHob && "hob" };
  if (Object.keys(pins).length === 0) return { fit, pins: chosen, droppedPins: false };
  const free = fitKitchen(room, { ...input, pins: {} });
  // When it does not fit either way, the walls are not the reason.
  return free.ok ? { fit: free, pins: {}, droppedPins: "all" } : { fit: free, pins: chosen, droppedPins: false };
}

/** The first kitchen that fits with the chosen walls, else the first that fits without them, else why the first one does not. */
export function chooseFirst(room: RoomDocument, templates: readonly KitchenTemplate[], input: Omit<KitchenInput, "template">): KitchenChoice & { template: KitchenTemplate } {
  let best: (KitchenChoice & { template: KitchenTemplate }) | null = null;
  for (const template of templates) {
    const choice = { template, ...chooseKitchen(room, { ...input, template }) };
    if (choice.fit.ok && !choice.droppedPins) return choice;
    if (!best || (choice.fit.ok && !best.fit.ok)) best = choice;
  }
  return best!;
}

export const chooseShape = (room: RoomDocument, shape: KitchenShape, input: Omit<KitchenInput, "template">) => chooseFirst(room, KITCHEN_TEMPLATES.filter((t) => t.shape === shape), input);
