"use client";

import { useMemo, useRef, type PointerEvent } from "react";

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { RoomContext } from "@/features/furniture/layout/collision";
import { boxCorners, cabinetBox } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { roomBounds } from "@/features/rooms/calculations/geometry";
import { draggedRows } from "@/lib/kitchen/direct";
import { alongOf, pointAt } from "@/lib/kitchen/run-frame";
import { findUnit, kitchenRuns } from "@/lib/kitchen/units";
import { freeObjects, planSnapLines } from "@/lib/kitchen/wall-view";
import { cn } from "@/lib/utils";

import { clickUnit } from "../../editor/actions";
import { pointerDrag, wasDragged } from "../../editor/pointer-drag";
import { canPick, useTools } from "../../editor/tools-store";
import { KitchenPlan } from "./kitchen-plan";
import { MeasureLayer } from "./measure-layer";
import { svgSpace, useMmPerPx } from "./svg-space";

type Props = { ctx: RoomContext; /** During a drag the kitchen as it would become. */ layout: LayoutDocument; selected: readonly string[]; allSizes: boolean };

/** The plan as a place to work: cabinets change their place in the row. Widths are pulled on the wall. */
export function AdjustPlan({ ctx, layout, selected, allSizes }: Props) {
  const canEdit = useLayoutEditor((s) => s.canEdit);
  const tool = useTools((s) => s.tool);
  const gesture = useTools((s) => s.gesture);
  const svg = useRef<SVGSVGElement>(null);
  const px = useMmPerPx(svg);
  const lines = useMemo(() => planSnapLines(ctx, layout), [ctx, layout]);
  const bounds = roomBounds(ctx.doc.walls);

  const grab = (id: string, e: PointerEvent) => {
    const frame = findUnit(kitchenRuns(ctx, layout), id)?.run.frame;
    if (!canPick(tool) || e.shiftKey || !frame) return;
    const space = svgSpace(svg.current);
    const ids = selected.includes(id) ? selected : [id];
    pointerDrag(e, { toMm: (x, y) => alongOf(frame, space(x, y)), drag: (copy) => ({ kind: copy ? "copy" : "move", id, ids }) });
  };

  const moving = gesture && !gesture.released && (gesture.drag.kind === "move" || gesture.drag.kind === "copy") ? gesture : null;
  const rows = moving && (moving.drag.kind === "move" || moving.drag.kind === "copy") ? draggedRows(kitchenRuns(ctx, moving.base), moving.drag) : [];
  const frame = rows[0]?.run.frame;
  const refused = moving?.outcome.reason != null;
  const landed = moving?.landing && frame ? [pointAt(frame, moving.landing.s, -100), pointAt(frame, moving.landing.s, 750)] : null;
  return (
    <KitchenPlan
      room={ctx.doc}
      layout={layout}
      wallLabels={allSizes}
      selectedIds={selected}
      onSelect={canEdit ? (id, e) => wasDragged() || clickUnit(id, { shift: e?.shiftKey, alt: e?.altKey }, selected) : undefined}
      onGrab={canEdit ? grab : undefined}
      svgRef={svg}
      className={cn("max-h-[56vh]", tool === "paint" && "[&_[role=button]]:cursor-copy")}
    >
      <g className="pointer-events-none">
        {freeObjects(layout).map(({ id, name, box, onCeiling }) => {
          const corners = boxCorners(box);
          const [x, y] = [corners.reduce((sum, p) => sum + p.x, 0) / 4, corners.reduce((sum, p) => sum + p.y, 0) / 4];
          return (
            <g key={id}>
              <polygon points={corners.map((p) => `${p.x},${p.y}`).join(" ")} strokeDasharray={onCeiling ? "40 30" : undefined} strokeWidth={10} className={cn("stroke-ink-2", onCeiling ? "fill-none" : "fill-surface-2")} />
              {box.widthMm >= 500 && (
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={80} className="fill-ink-2">
                  {name}
                </text>
              )}
            </g>
          );
        })}
      </g>
      {moving && frame && (
        <g className="pointer-events-none" strokeWidth={2 * px}>
          {moving.base.cabinets
            .filter((c) => rows.some((r) => r.units.some((u) => u.id === c.id)))
            .map((c) => (
              <polygon
                key={c.id}
                points={boxCorners(cabinetBox(c)).map((p) => `${p.x},${p.y}`).join(" ")}
                transform={`translate(${frame.u.x * moving.deltaMm} ${frame.u.y * moving.deltaMm})`}
                strokeDasharray={`${6 * px} ${4 * px}`}
                className={refused ? "fill-destructive/20 stroke-destructive" : "fill-primary/10 stroke-primary"}
              />
            ))}
          {landed && <line x1={landed[0].x} y1={landed[0].y} x2={landed[1].x} y2={landed[1].y} strokeWidth={3 * px} className="stroke-success" />}
        </g>
      )}
      {tool === "measure" && bounds && <MeasureLayer svgRef={svg} lines={lines} mmPerPx={px} area={{ x: bounds.minX - 450, y: bounds.minY - 450, width: bounds.maxX - bounds.minX + 900, height: bounds.maxY - bounds.minY + 900 }} />}
    </KitchenPlan>
  );
}
