"use client";

import { useEffect } from "react";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { useRoomEditor } from "@/features/rooms/store/editor-store";
import { kindOf } from "@/lib/kitchen/cabinets";
import { chooseFirst, chooseKitchen, fitKitchen, validPins, type KitchenChoice } from "@/lib/kitchen/choose";
import { editKitchen } from "@/lib/kitchen/edit";
import { applyFinishes, keptFinishes, type KitchenFinishes } from "@/lib/kitchen/finishes";
import { lastingId, type FitChange } from "@/lib/kitchen/fit-changes";
import { changesNow, keepReverts } from "@/lib/kitchen/reverts";
import { isEditedByHand, kitchenSignature } from "@/lib/kitchen/signature";
import { kitchenShape } from "@/lib/kitchen/summary";
import type { PinnedRole } from "@/lib/kitchen/wall-sets";
import { KITCHEN_TEMPLATES, templateById } from "@/lib/templates";
import type { KitchenLook, KitchenShape, KitchenTemplate } from "@/lib/templates/types";

import { applyLayout } from "./apply";
import { KITCHEN_LABELS as L } from "./labels";
import { isOldList, shownRecord, type KitchenRecord } from "./record";
import { useKitchenWizard } from "./store";

/** What step 3 does to the kitchen. "confirm": work done by hand would be lost, so the caller asks and calls again. */

export type StepResult = { status: "done"; note?: string } | { status: "confirm"; body?: string } | { status: "failed"; reason: string };

const DONE: StepResult = { status: "done" };

/** The choices that belong to each layout in the undo history. */
const records = new WeakMap<LayoutDocument, KitchenRecord>();

function open() {
  const { doc: layout, fillers } = useLayoutEditor.getState();
  const room = useRoomEditor.getState().doc;
  return layout && room ? { layout, room, fillers, record: useKitchenWizard.getState().record } : null;
}

/** Puts the layout in place as one undoable step, together with the choices that go with it. */
function commit(layout: LayoutDocument, next: KitchenRecord, sign: boolean): boolean {
  const before = useLayoutEditor.getState().doc;
  const { record, patch } = useKitchenWizard.getState();
  if (!before || !applyLayout(layout)) return false;
  const after = useLayoutEditor.getState().doc!;
  // Signed as it stands now: fillers may have followed the cabinets.
  const saved = sign ? { ...next, signature: kitchenSignature(after) } : next;
  records.set(before, record);
  records.set(after, saved);
  patch({ record: saved });
  return true;
}

/** A choice that leaves the layout as it is: no undo step, but undo and redo to this layout keep it. */
function remember(layout: LayoutDocument, record: KitchenRecord): StepResult {
  records.set(layout, record);
  useKitchenWizard.getState().patch({ record });
  return DONE;
}

const sinkPlace = ({ fit }: KitchenChoice) => fit.ok && JSON.stringify(fit.layout.cabinets.find((c) => kindOf(c.config) === "sink")?.placement);

/** `keep`: the sink goes back to its place in the same kitchen, so what was taken back before stays that way. */
function place(template: KitchenTemplate, choice: KitchenChoice, confirmed: boolean, finishes: KitchenRecord["finishes"], keep?: string[]): StepResult {
  const { layout, room, fillers, record } = open()!;
  if (!choice.fit.ok) return { status: "failed", reason: choice.fit.reason };
  if (!confirmed && isEditedByHand(layout, record.signature)) return { status: "confirm" };
  const { fit, pins } = choice;
  const kept = keep ? keepReverts(roomContext(room), { ...fit, changes: fit.changes.filter((c) => c.id !== "sink") }, keep, fillers) : { layout: fit.layout, changes: fit.changes, reverted: [] };
  if (!commit(kept.layout, { templateId: template.id, changes: kept.changes, reverted: kept.reverted, modules: fit.modules, pins, finishes, signature: null }, true)) return { status: "failed", reason: L.notApplied };
  return choice.droppedPins ? { status: "done", note: choice.droppedPins === "hob" ? L.hobDropped : L.pinsDropped } : DONE;
}

/** The finishes the kitchen has now, also those given on another step: the same kitchen fitted again keeps them. */
const colours = ({ layout, record }: NonNullable<ReturnType<typeof open>>) => {
  const { fronts, ...others } = keptFinishes(layout);
  const template = record.templateId ? templateById(record.templateId) : null;
  // Its own colour was not chosen by anybody, so its second colour stays too, unless that one was painted over.
  const own = record.finishes.fronts === undefined && template?.fronts === fronts && (!template?.accent || layout.cabinets.some((c) => c.config.materials.front));
  return { ...record.finishes, ...others, ...(fronts && !own ? { fronts } : {}) };
};

export function pickKitchen(template: KitchenTemplate, confirmed = false): StepResult {
  const state = open();
  if (!state) return DONE;
  const { layout, room, fillers, record } = state;
  const again = shownRecord(layout, record).templateId === template.id;
  // The card shows two colours, so it is placed in both: the colour chosen for another kitchen ends here.
  const own = ({ fronts, ...others }: KitchenRecord["finishes"]) => (fronts && !template.accent ? { ...others, fronts } : others);
  const finishes = own(again ? colours(state) : record.finishes);
  return place(template, chooseKitchen(room, { template, pins: record.pins, finishes, current: layout, fillers }), confirmed, own(record.finishes));
}

/** `look`: only the kitchens that the cards show. */
export function pickShape(shape: KitchenShape, confirmed = false, look: KitchenLook | "all" = "all"): StepResult {
  const state = open();
  if (!state) return DONE;
  const { layout, room, fillers, record } = state;
  const { templateId } = shownRecord(layout, record);
  const standing = KITCHEN_TEMPLATES.find((t) => t.id === templateId && t.shape === shape);
  const input = { pins: record.pins, current: layout, fillers };
  // The room has changed under it: the same kitchen again, when it still fits.
  const same = standing && { template: standing, ...chooseKitchen(room, { ...input, template: standing, finishes: colours(state) }) };
  const shown = KITCHEN_TEMPLATES.filter((t) => t.shape === shape && (look === "all" || t.looks.includes(look)));
  if (!same?.fit.ok && shown.length === 0) return DONE;
  const { template, ...choice } = same?.fit.ok ? same : chooseFirst(room, shown, { ...input, finishes: record.finishes });
  return place(template, choice, confirmed, record.finishes);
}

/** The ready-made kitchen that stands in the room; for one built by hand, the one of the same shape. */
function standingTemplate({ layout, room, record }: NonNullable<ReturnType<typeof open>>): KitchenTemplate {
  const { templateId } = shownRecord(layout, record);
  const shape = kitchenShape(roomContext(room), layout);
  return (templateId && templateById(templateId)) || KITCHEN_TEMPLATES.find((t) => t.shape === shape)!;
}

/** The same kitchen again, as it is coloured now. */
function refit(state: NonNullable<ReturnType<typeof open>>, template: KitchenTemplate, pins: KitchenRecord["pins"], ignoreWater: boolean): KitchenChoice {
  const { layout, room, fillers } = state;
  return { fit: fitKitchen(room, { template, pins, finishes: colours(state), current: layout, fillers, ignoreWater }), pins, droppedPins: false };
}

export function pinWall(role: PinnedRole, wallId: string | undefined, confirmed = false): StepResult {
  const state = open();
  if (!state) return DONE;
  const { layout, room, record } = state;
  const pins = validPins(room, { ...record.pins, [role]: wallId });
  if (layout.cabinets.length === 0) return remember(layout, { ...record, pins });
  const template = standingTemplate(state);
  return place(template, refit(state, template, pins, false), confirmed, record.finishes);
}

export function setFinish(patch: Partial<KitchenFinishes>): StepResult {
  const state = open();
  if (!state) return DONE;
  const { layout, record } = state;
  const next = { ...record, finishes: { ...record.finishes, ...patch } };
  const painted = applyFinishes(layout, patch);
  if (layout.cabinets.length === 0 || JSON.stringify(painted) === JSON.stringify(layout)) return remember(layout, next);
  return commit(painted, next, false) ? DONE : { status: "failed", reason: L.notApplied };
}

export function revertChange(change: FitChange, confirmed = false): StepResult {
  const state = open();
  if (!state || !change.revert) return DONE;
  const { layout, room, fillers, record } = state;
  const { revert } = change;
  if (revert.kind === "sink") {
    const template = standingTemplate(state);
    const pins = validPins(room, record.pins);
    const back = refit(state, template, pins, true);
    // It stands there because the user chose the wall, not because of the water.
    if (pins.sink && back.fit.ok && sinkPlace(back) === sinkPlace(refit(state, template, pins, false))) return { status: "failed", reason: L.sinkPinned };
    const result = place(template, back, confirmed, record.finishes, record.reverted);
    if (result.status === "confirm" && isOldList(record)) return { status: "confirm", body: L.oldList };
    return result.status === "failed" ? { status: "failed", reason: L.revertFailed } : result;
  }
  const edit = revert.kind === "width" ? ({ type: "resize", id: revert.itemId, widthMm: revert.widthMm } as const) : ({ type: "remove", id: revert.itemId } as const);
  const result = editKitchen(roomContext(room), layout, edit, undefined, fillers);
  // Work done by hand before stays known as such.
  const untouched = !isEditedByHand(layout, record.signature);
  if (!result) return { status: "failed", reason: L.revertFailed };
  const id = lastingId(standingTemplate(state), change) ?? change.id;
  const next = { ...record, changes: changesNow(roomContext(room), record.changes, layout, result.layout, record.modules), reverted: [...record.reverted.filter((r) => r !== id), id] };
  return commit(result.layout, next, untouched) ? DONE : { status: "failed", reason: L.revertFailed };
}

/** Undo and redo, on any step, bring back the card, the changes and the walls of that layout. */
export const followHistory = () =>
  useLayoutEditor.subscribe((s, prev) => {
    const record = s.doc && s.doc !== prev.doc ? records.get(s.doc) : undefined;
    if (record && record !== useKitchenWizard.getState().record) useKitchenWizard.getState().patch({ record });
  });

export function useRecordHistory() {
  useEffect(followHistory, []);
}
