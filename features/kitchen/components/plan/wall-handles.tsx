"use client";

import type { PointerEvent } from "react";

import type { Edge } from "@/lib/kitchen/arrange";
import type { Rect } from "@/lib/kitchen/wall-view";

import type { Gesture } from "../../editor/tools-store";
import { TOOL_LABELS as L } from "../../labels";

const HIT_PX = 44;

type HandleProps = { rect: Rect; y: (mm: number) => number; mmPerPx: number; onGrab: (e: PointerEvent) => void };

/** Green grip on the side of the selected cabinet; its touch area lies mostly outside, so a narrow cabinet stays clickable. */
export function EdgeHandle({ rect, y, mmPerPx: px, edge, onGrab }: HandleProps & { edge: Edge }) {
  const x = edge === "left" ? rect.left : rect.right;
  const middle = y((rect.bottom + rect.top) / 2);
  const inside = Math.min(HIT_PX / 4, (rect.right - rect.left) / px / 4);
  const from = edge === "left" ? -(HIT_PX - inside) : -inside;
  return (
    <g transform={`translate(${x} ${middle}) scale(${px})`} data-handle onPointerDown={onGrab} className="cursor-ew-resize touch-none">
      <title>{edge === "left" ? L.pullLeft : L.pullRight}</title>
      <rect x={from} y={-HIT_PX / 2 - 6} width={HIT_PX} height={HIT_PX + 12} fill="none" pointerEvents="all" />
      <rect x={-5} y={-20} width={10} height={40} rx={5} className="fill-primary stroke-card" strokeWidth={2} />
      <path d="M-1.5,-7v14M1.5,-7v14" className="stroke-card" strokeWidth={1} />
    </g>
  );
}

/** Grip under the selected upper cabinet: the whole upper row goes up and down with it. */
export function HeightHandle({ rect, y, mmPerPx: px, onGrab }: HandleProps) {
  return (
    <g transform={`translate(${(rect.left + rect.right) / 2} ${y(rect.bottom)}) scale(${px})`} data-handle onPointerDown={onGrab} className="cursor-ns-resize touch-none">
      <title>{L.pullHeight}</title>
      <rect x={-HIT_PX / 2 - 6} y={-HIT_PX / 4} width={HIT_PX + 12} height={HIT_PX} fill="none" pointerEvents="all" />
      <rect x={-20} y={-5} width={40} height={10} rx={5} className="fill-primary stroke-card" strokeWidth={2} />
      <path d="M-7,-1.5h14M-7,1.5h14" className="stroke-card" strokeWidth={1} />
    </g>
  );
}

/** Distance from the worktop to the upper cabinets. */
export function HeightDimension({ x, from, to, y, mmPerPx: px }: { x: number; from: number; to: number; y: (mm: number) => number; mmPerPx: number }) {
  return (
    <g className="pointer-events-none stroke-primary" strokeWidth={px}>
      <line x1={x} x2={x} y1={y(from)} y2={y(to)} />
      {[from, to].map((h) => (
        <line key={h} x1={x - 6 * px} x2={x + 6 * px} y1={y(h)} y2={y(h)} />
      ))}
      <g transform={`translate(${x} ${y((from + to) / 2)}) scale(${px})`}>
        <rect x={-22} y={-10} width={44} height={20} className="fill-card stroke-none" />
        <text textAnchor="middle" dominantBaseline="central" fontSize={13} className="fill-primary stroke-none font-semibold">
          {Math.round(to - from)}
        </text>
      </g>
    </g>
  );
}

/** The dragged cabinets as they follow the pointer: green where they can stand, red where they cannot. `rects` are their places before the drag. */
export function GestureMarks({ gesture, rects, y, mmPerPx: px, top }: { gesture: Gesture; rects: Rect[]; y: (mm: number) => number; mmPerPx: number; top: number }) {
  const { drag, deltaMm, outcome, plan, landing } = gesture;
  if (gesture.released) return null;
  const refused = outcome.reason !== null;
  const ghost = (r: Rect): Rect | null => {
    if (drag.kind === "move" || drag.kind === "copy") return { ...r, left: r.left + deltaMm, right: r.right + deltaMm };
    if (!refused || plan.valueMm === null) return null;
    if (drag.kind === "width") return drag.edge === "right" ? { ...r, right: r.left + plan.valueMm } : { ...r, left: r.right - plan.valueMm };
    return { ...r, bottom: r.bottom + deltaMm, top: r.top + deltaMm };
  };
  return (
    <g className="pointer-events-none">
      {rects.map((r, i) => {
        const g = ghost(r);
        return (
          g && (
            <rect
              key={i}
              x={g.left}
              y={y(g.top)}
              width={Math.max(0, g.right - g.left)}
              height={g.top - g.bottom}
              strokeWidth={2 * px}
              strokeDasharray={`${6 * px} ${4 * px}`}
              className={refused ? "fill-destructive/20 stroke-destructive" : "fill-primary/10 stroke-primary"}
            />
          )
        );
      })}
      {landing && <line x1={landing.s} x2={landing.s} y1={y(top)} y2={y(0)} strokeWidth={3 * px} className="stroke-success" />}
    </g>
  );
}
