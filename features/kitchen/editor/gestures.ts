import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { landingOf, parseSize, planDrag, planValue, runPlan, type Drag, type Plan } from "@/lib/kitchen/direct";

import { applyLayout } from "../apply";
import { TOOL_LABELS as L } from "../labels";
import { useTools, type Gesture, type ScreenPoint } from "./tools-store";

/** A drag from start to end: shown live as a preview, saved once when it is let go, and undone in one step. */

const newId = () => crypto.randomUUID();

function editor() {
  const { room, doc, canEdit, fillers } = useLayoutEditor.getState();
  return room && doc && canEdit ? { ctx: room, layout: doc, fillers } : null;
}

const show = (layout: LayoutDocument | null) => {
  if (useLayoutEditor.getState().preview !== layout) useLayoutEditor.getState().setPreview(layout);
};

/** The gesture is still going on: not let go, not cancelled with Esc and not finished by typing. */
export const isDragging = () => useTools.getState().gesture?.released === false;

function work(drag: Drag, base: LayoutDocument, plan: Plan): Pick<Gesture, "drag" | "plan" | "outcome" | "landing"> {
  const { ctx, fillers } = editor()!;
  const outcome = runPlan(ctx, base, drag, plan, newId, fillers);
  const moves = drag.kind === "move" || drag.kind === "copy";
  return { drag, plan, outcome, landing: moves && outcome.layout && plan.edits.length ? landingOf(ctx, outcome.layout, outcome.ids[0]) : null };
}

const preview = (g: Pick<Gesture, "plan" | "outcome">) => show(g.plan.edits.length ? g.outcome.layout : null);

export function beginDrag(drag: Drag, pointer: ScreenPoint): boolean {
  const now = editor();
  if (!now) return false;
  const next = work(drag, now.layout, { edits: [], valueMm: planDrag(now.ctx, now.layout, drag, 0).valueMm });
  useTools.setState({ gesture: { ...next, base: now.layout, deltaMm: 0, pointer, typed: "", released: false, applied: null }, selected: next.outcome.ids, message: null });
  return true;
}

/** The pointer moved. The kitchen is worked out again only when the cabinet reached the next step or place. */
export function dragTo(drag: Drag, deltaMm: number, pointer: ScreenPoint) {
  const { gesture } = useTools.getState();
  const now = editor();
  if (!gesture || gesture.released || !now) return;
  const plan = planDrag(now.ctx, gesture.base, drag, deltaMm);
  const same = JSON.stringify([plan, drag]) === JSON.stringify([gesture.plan, gesture.drag]);
  const next = same ? gesture : { ...gesture, ...work(drag, gesture.base, plan) };
  useTools.setState({ gesture: { ...next, deltaMm, pointer } });
  if (!same) preview(next);
}

function finish(gesture: Gesture) {
  const { outcome, plan } = gesture;
  show(null);
  const changed = plan.edits.length > 0 && outcome.layout !== null;
  const ok = changed && applyLayout(outcome.layout!);
  const refused = outcome.reason ?? (changed && !ok ? (useLayoutEditor.getState().notice ?? L.refused) : null);
  const moved = gesture.drag.kind === "move" || gesture.drag.kind === "copy";
  useTools.setState({
    // A size can still be typed right after the drag.
    gesture: moved ? null : { ...gesture, typed: "", released: true, applied: ok ? useLayoutEditor.getState().doc : null },
    message: refused ? { text: refused, tone: "refused" } : null,
    ...(ok ? { selected: outcome.ids } : {}),
  });
}

export function endDrag() {
  const { gesture } = useTools.getState();
  if (gesture && !gesture.released) finish(gesture);
}

/** Forgets the gesture; a drag that is going on leaves the kitchen as it was. */
export function cancelDrag() {
  if (!useTools.getState().gesture) return;
  show(null);
  useTools.setState({ gesture: null });
}

/** The gesture a typed number belongs to: the size being dragged, or the one just let go. */
export function typingGesture(): Gesture | null {
  const { gesture } = useTools.getState();
  if (!gesture || (gesture.drag.kind !== "width" && gesture.drag.kind !== "height")) return null;
  const doc = useLayoutEditor.getState().doc;
  return !gesture.released || doc === (gesture.applied ?? gesture.base) ? gesture : null;
}

/** A key for the size box; false when it is not one. */
export function typeKey(key: string): boolean {
  const gesture = typingGesture();
  if (!gesture) return false;
  const typed = /^[\d.,]$/.test(key) ? (gesture.typed + key).slice(0, 6) : key === "Backspace" && gesture.typed ? gesture.typed.slice(0, -1) : null;
  if (typed === null) return false;
  useTools.setState({ gesture: { ...gesture, typed } });
  return true;
}

/** Sets the typed size. It takes the place of the drag, so both together are one undo step. */
export function commitTyped(): boolean {
  const gesture = typingGesture();
  const now = editor();
  if (!gesture?.typed || !now || (gesture.drag.kind !== "width" && gesture.drag.kind !== "height")) return false;
  const valueMm = parseSize(gesture.typed);
  const next = valueMm === null ? null : work(gesture.drag, gesture.base, planValue(now.ctx, gesture.base, gesture.drag, valueMm));
  if (!next?.outcome.layout) {
    useTools.setState({ gesture: { ...gesture, typed: "" }, message: { text: next?.outcome.reason ?? L.typeNumber, tone: "refused" } });
    return true;
  }
  const { undo, redo } = useLayoutEditor.getState();
  if (gesture.applied) undo();
  finish({ ...gesture, ...next, applied: null });
  // The old result stays when the store does not take the new one.
  if (gesture.applied && next.plan.edits.length && !useTools.getState().gesture?.applied) {
    redo();
    useTools.setState({ gesture: { ...gesture, typed: "" } });
  }
  return true;
}
