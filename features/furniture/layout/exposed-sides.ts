import { add, dot, pointInPolygon, scale, sub } from "@/features/rooms/calculations/geometry";

import type { RoomContext } from "./collision";
import { objectBox, objectsOf } from "./objects";
import { cabinetBox, frame } from "./placement";
import type { LayoutDocument, PlacedCabinet, PlanBox } from "./types";

/** Up to this distance a wall or a neighbour still hides the side. */
const HIDDEN_WITHIN_MM = 100;
/** An appliance under the worktop is a little lower than the cabinets next to it. */
const APPLIANCE_LOWER_MM = 100;

/** Cabinets with at least one side that can be seen: no wall and no equally tall neighbour next to it. */
export function withExposedSide(ctx: RoomContext, layout: LayoutDocument): PlacedCabinet[] {
  const boxes = layout.cabinets.map((c) => ({ id: c.id, box: cabinetBox(c) }));
  for (const o of objectsOf(layout)) {
    const box = objectBox(o);
    if (box) boxes.push({ id: o.id, box: { ...box, topMm: box.topMm + APPLIANCE_LOWER_MM } });
  }
  const covers = (other: PlanBox, box: PlanBox) => other.bottomMm <= box.bottomMm + 1 && other.topMm >= box.topMm - 1;
  return layout.cabinets.filter((cabinet) => {
    if (cabinet.config.filler) return false;
    const box = cabinetBox(cabinet);
    const { u, v } = frame(box.rotationDeg);
    const middle = add(box.origin, scale(v, box.depthMm / 2));
    const hidden = (along: number) => {
      const at = add(middle, scale(u, along));
      return !pointInPolygon(at, ctx.polygon, 0) || boxes.some((o) => o.id !== cabinet.id && covers(o.box, box) && contains(o.box, at));
    };
    const exposed = (edge: number, dir: 1 | -1) => ![10, HIDDEN_WITHIN_MM].some((mm) => hidden(edge + dir * mm));
    return exposed(0, -1) || exposed(box.widthMm, 1);
  });
}

function contains(box: PlanBox, point: { x: number; y: number }): boolean {
  const { u, v } = frame(box.rotationDeg);
  const d = sub(point, box.origin);
  return dot(d, u) >= 0 && dot(d, u) <= box.widthMm && dot(d, v) >= 0 && dot(d, v) <= box.depthMm;
}
