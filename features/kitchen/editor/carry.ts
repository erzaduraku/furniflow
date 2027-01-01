import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { dropCard, type LibraryCard } from "@/lib/kitchen/place-card";
import type { Placed } from "@/lib/kitchen/place-group";

import { ADD_LABELS as L } from "../labels";
import { cancelDrag } from "./gestures";
import { keepCard } from "./library";
import { useTools } from "./tools-store";

/** A card dragged from the library to the wall: shown live, added in one step where it is let go. */

const TOLERANCE_PX = 6;
/** The place is worked out again only when the pointer went this far along the wall. */
const STEP_MM = 20;

let stopCarry: (() => void) | null = null;
let lastCarry = -Infinity;

/** The click that ends a drag must not add the card once more. */
export const wasCarried = () => performance.now() - lastCarry < 300;

export const cancelCarry = () => stopCarry?.();

/** The wall drawing under the pointer and the place along it. */
function under(x: number, y: number): { key: string; atMm: number } | null {
  const svg = document.elementFromPoint(x, y)?.closest<SVGSVGElement>("svg[data-drop-key]");
  const matrix = svg?.getScreenCTM();
  const key = svg?.dataset.dropKey;
  return svg && matrix && key ? { key, atMm: Math.round(new DOMPoint(x, y).matrixTransform(matrix.inverse()).x / STEP_MM) * STEP_MM } : null;
}

type Press = Pick<PointerEvent, "button" | "clientX" | "clientY" | "pointerId" | "pointerType">;

/** Follows the mouse or pen from the press on a card. A finger scrolls the list instead and adds with a tap. */
export function carryCard(press: Press, card: LibraryCard, onAdded: () => void) {
  if (press.button !== 0 || press.pointerType === "touch" || !useLayoutEditor.getState().canEdit) return;
  cancelCarry();
  let active = false;
  let frame = 0;
  let latest: PointerEvent | null = null;
  let place: { at: string; placed: Placed | { reason: string } } | null = null;

  const step = () => {
    frame = 0;
    const { room, doc, fillers, setPreview } = useLayoutEditor.getState();
    if (!latest || !room || !doc) return;
    const pointer = { x: latest.clientX, y: latest.clientY };
    const spot = under(pointer.x, pointer.y);
    const at = spot && `${spot.key}|${spot.atMm}`;
    if (!spot || !at) {
      place = null;
      setPreview(null);
    } else if (place?.at !== at) {
      place = { at, placed: dropCard(room, doc, card, spot.key, spot.atMm, { makeId: () => crypto.randomUUID(), rules: fillers }) };
      setPreview("reason" in place.placed ? null : place.placed.layout);
    }
    useTools.setState({ carried: { name: card.name, pointer, refused: place && "reason" in place.placed ? place.placed.reason : null, over: place !== null } });
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", stop);
    stopCarry = null;
    if (!active) return;
    lastCarry = performance.now();
    useLayoutEditor.getState().setPreview(null);
    useTools.setState({ carried: null });
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    if (!active) {
      if (Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) < TOLERANCE_PX) return;
      active = true;
      cancelDrag();
      useTools.setState({ message: null });
    }
    latest = e;
    frame ||= requestAnimationFrame(step);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    if (active) {
      latest = e;
      step();
    }
    const placed = place?.placed;
    stop();
    if (placed) {
      if (keepCard(card, () => placed)) onAdded();
    }
    else if (active) useTools.setState({ message: { text: L.dropOnWall, tone: "info" } });
  };
  stopCarry = stop;
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", stop);
}
