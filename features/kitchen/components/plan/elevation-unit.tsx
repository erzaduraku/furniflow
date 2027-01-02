"use client";

import type { PointerEvent } from "react";

import { isFloatingShelf, isLCorner } from "@/engines/cabinet";
import { floatingShelfThickness, shelfLevels } from "@/engines/cabinet/floating-shelf";
import type { PlacedCabinet } from "@/features/furniture/layout/types";
import { BASE_BOX_MM, kindOf } from "@/lib/kitchen/cabinets";
import type { Shown } from "@/lib/kitchen/wall-view";
import { cn } from "@/lib/utils";

import { canPick, useTools } from "../../editor/tools-store";
import { ADJUST_LABELS as L } from "../../labels";

const MIN_HIT_MM = 200;

/** Enter always; the space bar only selects, because it also leaves the other tools. */
export const isPress = (key: string) => key === "Enter" || (key === " " && canPick(useTools.getState().tool));

type Props = {
  unit: Shown;
  cabinet: PlacedCabinet | undefined;
  heightMm: number;
  y: (mm: number) => number;
  selected: boolean;
  /** Colour of the fronts, from the material. */
  color: string | null;
  /** The only one selected: its name is shown. */
  named: boolean;
  onSelect?: (id: string, keys: { shiftKey: boolean; altKey: boolean }) => void;
  onGrab?: (id: string, e: PointerEvent) => void;
};

/** Lines on a dark front are drawn light. */
function isDark(color: string | null): boolean {
  const [r, g, b] = (color?.match(/^#(..)(..)(..)$/) ?? []).slice(1).map((x) => parseInt(x, 16));
  return b !== undefined && r * 0.3 + g * 0.59 + b * 0.11 < 110;
}

/** One cabinet or dishwasher as its front looks. */
export function ElevationUnit({ unit, cabinet, heightMm: height, y, selected, color, named, onSelect, onGrab }: Props) {
  const bottom = cabinet?.placement.elevationMm ?? 0;
  // An end panel reaches the floor.
  const plinth = cabinet?.config.filler?.kind === "end" ? 0 : cabinet?.config.base?.height ?? (unit.kind === "dishwasher" ? Math.max(0, height - BASE_BOX_MM) : 0);
  const x = unit.s;
  const w = unit.widthMm;
  const top = y(bottom + height);
  const frontHeight = height - plinth;
  const section = cabinet?.config.sections[0];
  const shelves = cabinet && isFloatingShelf(cabinet.config) ? shelfLevels(cabinet.config) : [];
  const thick = cabinet ? floatingShelfThickness(cabinet.config) : 0;
  const kind = unit.kind === "dishwasher" || !cabinet ? "dishwasher" : kindOf(cabinet.config);
  const drawers = kind === "drawer" || kind === "cooktop" ? (section?.drawerCount ?? 3) : 0;
  // Of an L-shaped corner this wall shows one leaf; the handle is on the leaf of its own wall.
  const arm = cabinet && isLCorner(cabinet.config) ? { side: cabinet.config.blindCorner?.side, depth: cabinet.config.depth + cabinet.config.frontThickness } : null;
  const leaf = arm && unit.kind !== "filler" ? { side: arm.side, x: arm.side === "right" ? x + w - arm.depth : x + arm.depth } : null;
  const doors = section?.front === "doors" && !cabinet?.config.filler && !(arm && unit.kind === "filler") ? section.doorCount : 0;
  const name = (unit.kind !== "dishwasher" && cabinet?.name) || "";
  const label = name || L.kinds.appliance;
  const labelWidth = Math.max(460, label.length * 40 + 80);
  return (
    <g
      onClick={onSelect && ((e) => onSelect(unit.id, e))}
      onPointerDown={onGrab && ((e) => onGrab(unit.id, e))}
      onKeyDown={onSelect && ((e) => isPress(e.key) && (e.preventDefault(), onSelect(unit.id, e)))}
      tabIndex={onSelect ? 0 : undefined}
      role={onSelect ? "button" : undefined}
      aria-label={name || undefined}
      aria-pressed={onSelect ? selected : undefined}
      className={cn(onSelect && "cursor-pointer outline-none focus-visible:opacity-70")}
    >
      {shelves.map((level) => (
        <rect key={level} x={x} y={y(bottom + level + thick)} width={w} height={thick} style={color ? { fill: color } : undefined} className={cn("fill-surface-2/60 stroke-ink-2", selected && "stroke-primary", selected && !color && "fill-accent")} strokeWidth={selected ? 30 : 8} />
      ))}
      {/* Between floating shelves the wall is seen, but a press there still means them. */}
      {shelves.length > 0 ? <rect x={x} y={top - Math.max(0, MIN_HIT_MM - height) / 2} width={w} height={Math.max(height, MIN_HIT_MM)} fill="none" pointerEvents="all" /> : (
        <rect x={x} y={top} width={w} height={frontHeight} style={color ? { fill: color } : undefined} className={cn("fill-surface-2/60 stroke-ink-2", selected && "stroke-primary", selected && !color && "fill-accent")} strokeWidth={selected ? 30 : 8} />
      )}
      {plinth > 0 && <rect x={x} y={y(bottom + plinth)} width={w} height={plinth} className="fill-ink-2" />}
      <g className={cn("pointer-events-none", isDark(color) ? "stroke-card" : selected ? "stroke-primary" : "stroke-ink-2")} strokeWidth={12} fill="none">
        {Array.from({ length: drawers }, (_, i) => {
          const h = frontHeight / drawers;
          return (
            <g key={i}>
              {i > 0 && <line x1={x} x2={x + w} y1={top + i * h} y2={top + i * h} strokeWidth={8} />}
              <line x1={x + w / 2 - 80} x2={x + w / 2 + 80} y1={top + i * h + h / 2} y2={top + i * h + h / 2} />
            </g>
          );
        })}
        {leaf && <line x1={leaf.x} x2={leaf.x} y1={top} y2={top + frontHeight} strokeWidth={8} />}
        {doors === 2 && <line x1={x + w / 2} x2={x + w / 2} y1={top} y2={top + frontHeight} strokeWidth={8} />}
        {doors > 0 &&
          (doors === 2 ? [w / 2 - 50, w / 2 + 50] : [leaf?.side === "right" ? 70 : w - 70]).map((dx) => <line key={dx} x1={x + dx} x2={x + dx} y1={top + 80} y2={top + 260} />)}
        {kind === "dishwasher" && <line x1={x + w * 0.2} x2={x + w * 0.8} y1={top + 90} y2={top + 90} />}
        {(kind === "hob" || kind === "oven") && <rect x={x + 60} y={top + (kind === "oven" ? frontHeight * 0.35 : 80)} width={w - 120} height={Math.min(420, frontHeight - 240)} className="fill-foreground/80" />}
        {kind === "cooktop" && <rect x={x + 60} y={top - 30} width={w - 120} height={30} className="fill-foreground/80" />}
        {kind === "fridge" && <line x1={x} x2={x + w} y1={top + frontHeight * 0.3} y2={top + frontHeight * 0.3} strokeWidth={8} />}
        {kind === "open" && !shelves.length && <line x1={x} x2={x + w} y1={top + frontHeight / 2} y2={top + frontHeight / 2} strokeWidth={8} />}
      </g>
      {kind === "filler" && onSelect && <rect x={x + w / 2 - Math.max(w, MIN_HIT_MM) / 2} y={top} width={Math.max(w, MIN_HIT_MM)} height={height} fill="none" pointerEvents="all" />}
      {named && (
        <g className="pointer-events-none">
          <rect x={x + w / 2 - labelWidth / 2} y={top - 150} width={labelWidth} height={110} rx={55} className="fill-primary" />
          <text x={x + w / 2} y={top - 95} textAnchor="middle" dominantBaseline="central" fontSize={70} className="fill-primary-foreground font-semibold">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

/** Length under or over the drawing. */
export function Dimension({ from, to, at }: { from: number; to: number; at: number }) {
  return (
    <g className="pointer-events-none stroke-primary" strokeWidth={6}>
      <line x1={from} x2={to} y1={at} y2={at} />
      <line x1={from} x2={from} y1={at - 35} y2={at + 35} />
      <line x1={to} x2={to} y1={at - 35} y2={at + 35} />
      <rect x={(from + to) / 2 - 110} y={at - 45} width={220} height={90} className="fill-card stroke-none" />
      <text x={(from + to) / 2} y={at} textAnchor="middle" dominantBaseline="central" fontSize={80} className="fill-primary stroke-none font-semibold">
        {Math.round(to - from)}
      </text>
    </g>
  );
}
