import type { Drag } from "@/lib/kitchen/direct";

import { beginDrag, cancelDrag, dragTo, endDrag, isDragging } from "./gestures";

/** Follows the pointer from the press on a cabinet or handle until it is let go. A short press stays a click. */

const TOLERANCE_PX = { mouse: 4, touch: 10 };
let lastDrag = -Infinity;

/** The click that ends a drag must not select or paint. */
export const wasDragged = () => performance.now() - lastDrag < 300;

type Press = Pick<PointerEvent, "button" | "clientX" | "clientY" | "pointerId" | "pointerType">;
type Options = {
  /** Millimetres along the row (or upwards) under a point of the screen. */
  toMm: (x: number, y: number) => number;
  drag: (copy: boolean) => Drag;
  onEnd?: () => void;
};

export function pointerDrag(press: Press, { toMm, drag, onEnd }: Options) {
  if (press.button !== 0) return;
  lastDrag = -Infinity;
  const from = toMm(press.clientX, press.clientY);
  let active = false;
  let frame = 0;
  let latest: PointerEvent | null = null;

  const step = () => {
    frame = 0;
    if (latest) dragTo(drag(latest.ctrlKey || latest.metaKey), toMm(latest.clientX, latest.clientY) - from, { x: latest.clientX, y: latest.clientY });
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    if (active) lastDrag = performance.now();
    onEnd?.();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    if (!active) {
      const tolerance = press.pointerType === "touch" ? TOLERANCE_PX.touch : TOLERANCE_PX.mouse;
      if (Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) < tolerance) return;
      active = beginDrag(drag(e.ctrlKey || e.metaKey), { x: e.clientX, y: e.clientY });
      if (!active) return stop();
    }
    // Finished by Esc or by a typed number: the rest of the way counts for nothing.
    if (!isDragging()) return;
    latest = e;
    // At most one kitchen per drawn frame.
    frame ||= requestAnimationFrame(step);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    if (active && frame) step();
    stop();
    if (active) endDrag();
  };
  const onCancel = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    stop();
    if (active) cancelDrag();
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}
