"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Raycaster, Vector2, Vector3, type Object3D } from "three";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { planToWorld, worldToPlan } from "@/features/rooms/three/units";
import { alongOf, pointAt } from "@/lib/kitchen/run-frame";
import { itemBehind } from "@/lib/kitchen/panels";
import { findUnit, kitchenRuns, type KitchenRun } from "@/lib/kitchen/units";

import { clickUnit, select } from "../editor/actions";
import { pointerDrag, wasDragged } from "../editor/pointer-drag";
import { canPick, useTools } from "../editor/tools-store";

const CLICK_PX = 4;

/** Cabinet or appliance an object of the scene belongs to; the groups are named after them. */
function itemOf(object: Object3D): string | null {
  let id: string | null = null;
  for (let o: Object3D | null = object; o; o = o.parent) {
    const [kind, name] = o.name.split(":");
    if (name && (kind === "cabinet" || kind === "object")) id = name;
  }
  return id;
}

/** Working in the 3D view: a click selects or paints a cabinet, dragging a selected one moves it. Elsewhere the drag turns the view. */
export function Direct3d({ selected }: { selected: readonly string[] }) {
  const get = useThree((s) => s.get);
  const marked = useRef(selected);
  useEffect(() => {
    marked.current = selected;
  }, [selected]);

  useEffect(() => {
    const canvas = get().gl.domElement;
    const raycaster = new Raycaster();
    const aim = (x: number, y: number) => {
      const r = canvas.getBoundingClientRect();
      raycaster.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), get().camera);
      return raycaster;
    };
    const itemAt = (x: number, y: number) => {
      const hit = aim(x, y).intersectObjects(get().scene.children, true).find((h) => "isMesh" in h.object && isShown(h.object));
      const id = hit ? itemOf(hit.object) : null;
      const { doc } = useLayoutEditor.getState();
      return { id: id && doc ? itemBehind(doc, id) : id, point: hit?.point ?? new Vector3() };
    };
    /** Place along the row under the pointer: where its ray comes closest to the line of the row through the pressed point. */
    const alongRow = (run: KitchenRun, pressed: Vector3) => {
      const line = new Vector3(...planToWorld(pointAt(run.frame, 1000, 0))).sub(new Vector3(...planToWorld(pointAt(run.frame, 0, 0)))).normalize();
      let last = 0;
      return (x: number, y: number) => {
        const { origin, direction } = aim(x, y).ray;
        const w = pressed.clone().sub(origin);
        const cos = line.dot(direction);
        const across = 1 - cos * cos;
        // Looking straight along the row, the pointer says nothing about the place.
        if (across > 0.01) {
          const p = pressed.clone().addScaledVector(line, (cos * direction.dot(w) - line.dot(w)) / across);
          last = alongOf(run.frame, worldToPlan([p.x, p.y, p.z]).point);
        }
        return last;
      };
    };

    let press: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      press = { x: e.clientX, y: e.clientY };
      const { room, doc, canEdit } = useLayoutEditor.getState();
      if (!room || !doc || !canEdit || !canPick(useTools.getState().tool) || e.shiftKey) return;
      const { id, point } = itemAt(e.clientX, e.clientY);
      const found = id && marked.current.includes(id) ? findUnit(kitchenRuns(room, doc), id) : null;
      const controls = get().controls as { enabled: boolean } | null;
      if (!found || !controls) return;
      controls.enabled = false;
      const ids = marked.current;
      pointerDrag(e, { toMm: alongRow(found.run, point), drag: (copy) => ({ kind: copy ? "copy" : "move", id: found.unit.id, ids }), onEnd: () => (controls.enabled = true) });
    };
    const onUp = (e: PointerEvent) => {
      const click = press && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= CLICK_PX;
      press = null;
      const { room, doc, canEdit } = useLayoutEditor.getState();
      if (!click || wasDragged() || !room || !doc || !canEdit) return;
      const { id } = itemAt(e.clientX, e.clientY);
      if (id && (findUnit(kitchenRuns(room, doc), id) || doc.cabinets.some((c) => c.id === id))) clickUnit(id, { shift: e.shiftKey, alt: e.altKey }, marked.current);
      else if (canPick(useTools.getState().tool) && !e.shiftKey) select([]);
    };
    // In the capture phase of the parent: before the camera controls hear of it.
    const host = canvas.parentElement ?? canvas;
    host.addEventListener("pointerdown", onDown, true);
    host.addEventListener("pointerup", onUp);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
      host.removeEventListener("pointerup", onUp);
    };
  }, [get]);

  return null;
}

function isShown(object: Object3D): boolean {
  for (let o: Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}
