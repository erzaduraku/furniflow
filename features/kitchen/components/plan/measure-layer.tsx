"use client";

import { useState, type RefObject } from "react";

import { distanceMm, snapPoint, type MeasurePoint, type Snapped, type SnapLines } from "@/lib/kitchen/wall-view";

import { TOOL_LABELS as L } from "../../labels";
import { svgPoint } from "./svg-space";

const SNAP_PX = 14;

type Props = { svgRef: RefObject<SVGSVGElement | null>; lines: SnapLines; mmPerPx: number; area: { x: number; y: number; width: number; height: number } };

/** "Mat": two clicks give a distance. It lies over the drawing while the tool is on, and nothing of it is saved. */
export function MeasureLayer({ svgRef, lines, mmPerPx, area }: Props) {
  const [points, setPoints] = useState<MeasurePoint[]>([]);
  const [hover, setHover] = useState<Snapped | null>(null);
  const at = (e: { clientX: number; clientY: number }) => snapPoint(svgPoint(svgRef.current, e.clientX, e.clientY), lines, SNAP_PX * mmPerPx);
  const [from, to] = [points[0], points[1] ?? (points.length === 1 ? hover : null)];
  const px = mmPerPx;
  return (
    <g>
      <rect
        {...area}
        fill="none"
        pointerEvents="all"
        className="cursor-crosshair touch-manipulation"
        onPointerMove={(e) => e.pointerType !== "touch" && setHover(at(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const p = at(e);
          setPoints(points.length === 1 ? [points[0], p] : [p]);
        }}
      />
      <g className="pointer-events-none stroke-measure" strokeWidth={2 * px}>
        {hover?.onX && <line x1={hover.x} x2={hover.x} y1={area.y} y2={area.y + area.height} className="stroke-success" strokeWidth={px} strokeDasharray={`${6 * px} ${4 * px}`} />}
        {hover?.onY && <line x1={area.x} x2={area.x + area.width} y1={hover.y} y2={hover.y} className="stroke-success" strokeWidth={px} strokeDasharray={`${6 * px} ${4 * px}`} />}
        {hover && <circle cx={hover.x} cy={hover.y} r={5 * px} className="fill-card" />}
        {from && <circle cx={from.x} cy={from.y} r={5 * px} className="fill-measure" />}
        {from && to && (
          <>
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
            <circle cx={to.x} cy={to.y} r={5 * px} className="fill-measure" />
            <g transform={`translate(${(from.x + to.x) / 2} ${(from.y + to.y) / 2}) scale(${px})`}>
              <rect x={-44} y={-15} width={88} height={30} rx={8} className="fill-measure stroke-none" />
              <text textAnchor="middle" dominantBaseline="central" fontSize={15} className="fill-card stroke-none font-semibold">
                {L.measured(distanceMm(from, to))}
              </text>
            </g>
          </>
        )}
      </g>
    </g>
  );
}
