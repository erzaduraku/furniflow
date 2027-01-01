import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { RoomContext } from "@/features/furniture/layout/collision";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { moveEdits } from "@/lib/kitchen/direct";
import type { KitchenEdit } from "@/lib/kitchen/edit";
import { copyTimes, runEdits } from "@/lib/kitchen/edit-many";
import type { FillerRules } from "@/lib/kitchen/filler-rules";
import { frontMaterial, hasFront, paintFronts, sameFinish } from "@/lib/kitchen/paint";
import { isFillerItem, kitchenRuns } from "@/lib/kitchen/units";

import { applyLayout } from "../apply";
import { TOOL_LABELS as L } from "../labels";
import { cancelDrag } from "./gestures";
import { useTools, type Tool } from "./tools-store";

/** What the buttons, keys and clicks of step "Rregullo" do. Each one is a single undo step. */

const newId = () => crypto.randomUUID();
const refuse = (text: string) => useTools.setState({ message: { text, tone: "refused" } });

export type Change = { layout: LayoutDocument; ids?: string[]; info?: string } | { reason: string } | null;

export function change(make: (now: { ctx: RoomContext; layout: LayoutDocument; fillers: FillerRules }) => Change): boolean {
  const { room, doc, canEdit, fillers } = useLayoutEditor.getState();
  if (!room || !doc || !canEdit) return false;
  cancelDrag();
  useTools.setState({ message: null });
  const next = make({ ctx: room, layout: doc, fillers });
  if (!next) return false;
  if ("reason" in next) {
    refuse(next.reason);
    return false;
  }
  if (next.layout !== doc && !applyLayout(next.layout)) {
    refuse(useLayoutEditor.getState().notice ?? L.refused);
    return false;
  }
  useTools.setState({ ...(next.ids ? { selected: next.ids } : {}), message: next.info ? { text: next.info, tone: "info" } : null });
  return true;
}

/** Changes of the row; the cabinets in `keep` stay selected, otherwise the one the edit names. */
export const editRow = (edits: readonly KitchenEdit[], keep?: string[]) =>
  change(({ ctx, layout, fillers }) => {
    const { result, reason } = runEdits(ctx, layout, edits, newId, fillers);
    return result ? { layout: result.layout, ids: keep ?? (result.selectId ? [result.selectId] : []) } : { reason: reason ?? L.refused };
  });

export const duplicate = (ids: readonly string[], times = 1) =>
  change(({ ctx, layout, fillers }) => {
    const copies = copyTimes(ctx, layout, ids, times, newId, fillers);
    if (!copies) return { reason: runEdits(ctx, layout, ids.map((id) => ({ type: "duplicate", id })), newId, fillers).reason ?? L.refused };
    return { layout: copies.layout, ids: copies.ids, info: copies.added < times ? L.copiesFit(copies.added, times) : undefined };
  });

export function remove(ids: readonly string[]) {
  const fillers = new Set(useLayoutEditor.getState().doc?.cabinets.filter(isFillerItem).map((c) => c.id));
  const doc = useLayoutEditor.getState().doc;
  const heightOf = (id: string) => doc?.cabinets.find((c) => c.id === id)?.placement.elevationMm ?? 0;
  // Fillers first: they change or go by themselves once the cabinet beside them is gone. Then from the top: a second row stands on the upper one.
  const ordered = [...ids.filter((id) => fillers.has(id)), ...ids.filter((id) => !fillers.has(id)).sort((a, b) => heightOf(b) - heightOf(a))];
  return ids.length > 0 && editRow(ordered.map((id) => ({ type: "remove", id })), []);
}

/** One place to the left or right; the chosen cabinets of a row go together. */
export const shift = (ids: readonly string[], by: -1 | 1) =>
  change(({ ctx, layout, fillers }) => {
    const rows = kitchenRuns(ctx, layout).flatMap((run) => {
      const mine = run.units.filter((u) => ids.includes(u.id));
      return mine.length ? [{ run, id: mine[0].id, ids: mine.map((u) => u.id), toIndex: run.units.indexOf(mine[0]) + by }] : [];
    });
    const edits = moveEdits(rows);
    if (!edits.length) return null;
    const { result, reason } = runEdits(ctx, layout, edits, newId, fillers);
    return result ? { layout: result.layout } : { reason: reason ?? L.refused };
  });

/** A change of the look only: the row stays as it is. */
export const changeLook = (edit: (layout: LayoutDocument) => LayoutDocument) => change(({ layout }) => ({ layout: edit(layout) }));

export const paint = (ids: readonly string[], materialId: string) => changeLook((layout) => paintFronts(layout, ids, materialId));

function paintClick(id: string, keys: ClickKeys) {
  const { paint: brush } = useTools.getState();
  const layout = useLayoutEditor.getState().doc;
  const cabinet = layout?.cabinets.find((c) => c.id === id);
  if (!layout || !cabinet || !hasFront(cabinet)) return refuse(L.noFront);
  if (keys.alt || brush.mode === "pick") {
    const materialId = frontMaterial(layout, cabinet);
    useTools.setState({ paint: { materialId: materialId ?? brush.materialId, mode: "one" }, message: materialId ? null : { text: L.noFinish, tone: "refused" } });
    return;
  }
  if (!brush.materialId) return refuse(L.pickFirst);
  paint(keys.shift || brush.mode === "same" ? sameFinish(layout, id) : [id], brush.materialId);
}

export type ClickKeys = { shift?: boolean; alt?: boolean };

/** A click on a cabinet, in the wall view, the plan or 3D. `selected` is what is marked now. */
export function clickUnit(id: string, keys: ClickKeys, selected: readonly string[]) {
  const { tool, adding } = useTools.getState();
  if (tool === "measure") return;
  if (tool === "paint") return paintClick(id, keys);
  const more = keys.shift || adding;
  select(!more ? [id] : selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
}

export function select(selected: string[]) {
  cancelDrag();
  useTools.setState({ selected, message: null });
}

/** Choosing the tool that is on goes back to selecting. */
export function setTool(tool: Tool) {
  cancelDrag();
  const state = useTools.getState();
  useTools.setState({ tool: state.tool === tool ? "select" : tool, message: null, paint: { ...state.paint, mode: "one" } });
}
