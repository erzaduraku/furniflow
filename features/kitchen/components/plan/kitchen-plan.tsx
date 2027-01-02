"use client";

import { useMemo, type PointerEvent, type ReactNode, type Ref } from "react";

import { objectBox } from "@/features/furniture/layout/objects";
import { boxCenter, boxCorners, cabinetBox, cabinetOutline, categoryOf } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlanBox } from "@/features/furniture/layout/types";
import { add, inwardNormal, orientation, pointAlongWall, roomBounds, scale, sub, wallAngleDeg, wallOutline, wallLength } from "@/features/rooms/calculations/geometry";
import type { Point, RoomDocument } from "@/features/rooms/types";
import { kindOf } from "@/lib/kitchen/cabinets";
import { DISHWASHER_ID, EXTRACTOR_HOB, hostedAppliances } from "@/lib/kitchen/fittings";
import { KITCHEN_WORDS } from "@/lib/kitchen/labels";
import { wallLetter } from "@/lib/kitchen/room-shapes";
import { cn } from "@/lib/utils";

import { KITCHEN_LABELS, ROOM_LABELS } from "../../labels";
import { isPress } from "./elevation-unit";

const path = (points: Point[]) => `M${points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join("L")}Z`;

export type PlanProps = {
  room: RoomDocument;
  layout: LayoutDocument;
  /** Card preview: no texts. */
  compact?: boolean;
  wallLabels?: boolean;
  highlight?: ReadonlySet<string>;
  selectedIds?: readonly string[];
  onSelect?: (id: string, e?: { shiftKey: boolean; altKey: boolean }) => void;
  /** Press on a cabinet, for dragging it. */
  onGrab?: (id: string, e: PointerEvent) => void;
  svgRef?: Ref<SVGSVGElement>;
  /** Drawn on top, in millimetres of the plan. */
  children?: ReactNode;
  note?: string;
  className?: string;
};

/** Top plan of a kitchen, drawn from the same documents as everything else (plan mm, y down). */
export function KitchenPlan({ room, layout, compact = false, wallLabels = false, highlight, selectedIds = [], onSelect, onGrab, svgRef, children, note, className }: PlanProps) {
  const view = useMemo(() => ({ hosted: hostedAppliances(layout), orient: orientation(room.walls) || 1 }), [room, layout]);
  const bounds = roomBounds(room.walls);
  if (!bounds || room.walls.length < 3) return null;
  const margin = compact ? 100 : wallLabels ? 450 : 200;
  const box = { x: bounds.minX - margin, y: bounds.minY - margin, w: bounds.maxX - bounds.minX + margin * 2, h: bounds.maxY - bounds.minY + margin * 2 };
  const font = Math.max(box.w, box.h) / 34;
  const { orient } = view;

  // The front of a dishwasher is not drawn apart from the machine.
  const cabinets = layout.cabinets.filter((c) => categoryOf(c.config) !== "wall" && c.config.filler?.kind !== "dishwasher");
  const uppers = layout.cabinets.filter((c) => categoryOf(c.config) === "wall");
  const dishwashers = (layout.objects ?? []).flatMap((o) => {
    const b = o.catalogId === DISHWASHER_ID ? objectBox(o) : null;
    return b ? [{ id: o.id, box: b }] : [];
  });
  const items = [
    ...cabinets.map((c) => ({ id: c.id, box: cabinetBox(c), outline: cabinetOutline(c), name: c.name, kind: kindOf(c.config), appliances: view.hosted.get(c.id) ?? [] })),
    ...dishwashers.map((d) => ({ id: d.id, box: d.box, name: `${KITCHEN_WORDS.kinds.dishwasher} 60`, kind: "dishwasher" as const, appliances: [] as string[] })),
  ];

  return (
    <svg ref={svgRef} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className={cn("h-auto w-full", onGrab && "touch-none select-none", className)} role={onSelect ? "group" : "img"} aria-label={ROOM_LABELS.plan}>
      <path d={path(room.walls.map((w) => w.start))} className="fill-background" />
      {room.walls.map((w, i) => (
        <path key={w.id} d={path(wallOutline(room.walls, i, orient))} className="fill-foreground/85" />
      ))}
      {room.openings.map((o) => {
        const wall = room.walls.find((w) => w.id === o.wallId);
        if (!wall) return null;
        const out = scale(inwardNormal(wall, orient), -wall.thicknessMm);
        const a = pointAlongWall(wall, o.offsetMm);
        const b = pointAlongWall(wall, o.offsetMm + o.widthMm);
        const swing = o.type === "door" && o.opensInward && (o.swing === "left" || o.swing === "right");
        const hinge = o.swing === "right" ? b : a;
        const other = o.swing === "right" ? a : b;
        const open = add(hinge, scale(inwardNormal(wall, orient), o.widthMm));
        const turn = (other.x - hinge.x) * (open.y - hinge.y) - (other.y - hinge.y) * (open.x - hinge.x);
        return (
          <g key={o.id}>
            <path d={path([a, b, add(b, out), add(a, out)])} className={o.type === "window" ? "fill-accent stroke-primary" : "fill-background"} strokeWidth={o.type === "window" ? 16 : 0} />
            {swing && (
              <>
                <path d={`M${other.x},${other.y}A${o.widthMm},${o.widthMm} 0 0 ${turn > 0 ? 1 : 0} ${open.x},${open.y}`} fill="none" className="stroke-muted-2" strokeWidth={12} strokeDasharray="50 40" />
                <line x1={hinge.x} y1={hinge.y} x2={open.x} y2={open.y} className="stroke-ink-2" strokeWidth={28} />
              </>
            )}
          </g>
        );
      })}

      {items.map((item) => (
        <PlanItem key={item.id} item={item} changed={highlight?.has(item.id) ?? false} selected={selectedIds.includes(item.id)} onSelect={onSelect} onGrab={onGrab} />
      ))}
      {uppers.map((c) => (
        <path key={c.id} d={path(boxCorners(cabinetBox(c)))} fill="none" className={cn("pointer-events-none stroke-primary", selectedIds.includes(c.id) && "fill-primary/10")} strokeWidth={compact ? 14 : 10} strokeDasharray="60 45" />
      ))}
      {!compact && items.map((item) => <PlanLabel key={item.id} item={item} font={font * 0.85} />)}

      {wallLabels &&
        room.walls.map((wall) => {
          const at = add(pointAlongWall(wall, wallLength(wall) / 2), scale(inwardNormal(wall, orient), -(wall.thicknessMm + 170)));
          const deg = wallAngleDeg(wall);
          return (
            <text key={wall.id} x={at.x} y={at.y} fontSize={font} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${deg > 90 && deg <= 270 ? deg - 180 : deg} ${at.x} ${at.y})`} className="fill-ink-2 font-semibold">
              {KITCHEN_LABELS.planWall(wallLetter(room.walls, wall.id), Math.round(Math.hypot(...Object.values(sub(wall.end, wall.start)) as [number, number])))}
            </text>
          );
        })}
      {note && !compact && (
        <text x={(bounds.minX + bounds.maxX) / 2} y={(bounds.minY + bounds.maxY) / 2} fontSize={font} textAnchor="middle" className="fill-muted-2">
          {note}
        </text>
      )}
      {children}
    </svg>
  );
}

type Item = { id: string; box: PlanBox; outline?: Point[]; name: string; kind: ReturnType<typeof kindOf> | "dishwasher"; appliances: string[] };

function PlanItem({ item, changed, selected, onSelect, onGrab }: { item: Item; changed: boolean; selected: boolean } & Pick<PlanProps, "onSelect" | "onGrab">) {
  const c = boxCenter(item.box);
  const { widthMm: w, depthMm: d, rotationDeg } = item.box;
  const sink = item.kind === "sink";
  const hob = item.kind === "hob" || item.kind === "cooktop" || item.appliances.includes(EXTRACTOR_HOB);
  const filler = item.kind === "filler";
  const fill = changed ? "fill-attention-soft stroke-attention" : filler ? "fill-surface-2 stroke-muted-2" : item.kind === "fridge" || item.kind === "oven" || item.kind === "tall" ? "fill-muted stroke-ink-2" : "fill-wood/20 stroke-wood";
  return (
    <g
      onClick={onSelect && ((e) => onSelect(item.id, e))}
      onPointerDown={onGrab && ((e) => onGrab(item.id, e))}
      onKeyDown={onSelect && ((e) => isPress(e.key) && (e.preventDefault(), onSelect(item.id, e)))}
      tabIndex={onSelect ? 0 : undefined}
      role={onSelect ? "button" : undefined}
      aria-label={onSelect ? item.name : undefined}
      aria-pressed={onSelect ? selected : undefined}
      className={onSelect ? "cursor-pointer outline-none focus-visible:opacity-70" : undefined}
    >
      <path d={path(item.outline ?? boxCorners(item.box))} className={cn(fill, selected && "fill-accent stroke-primary")} strokeWidth={selected ? 34 : changed ? 18 : 10} />
      {/* A strip is too narrow to hit. */}
      {filler && onSelect && <path d={path(boxCorners(item.box))} fill="none" pointerEvents="all" className="stroke-transparent" strokeWidth={120} />}
      {(sink || hob) && (
        <g transform={`translate(${c.x} ${c.y}) rotate(${rotationDeg})`} className="pointer-events-none fill-card stroke-ink-2" strokeWidth={10}>
          {sink && <rect x={-w * 0.3} y={-d * 0.32} width={w * 0.6} height={d * 0.42} rx={50} />}
          {hob && [-1, 1].flatMap((x) => [-1, 1].map((y) => <circle key={`${x}${y}`} cx={x * 100} cy={y * 80 - d * 0.12} r={55} fill="none" />))}
        </g>
      )}
    </g>
  );
}

/** Average glyph width of the interface font, as a part of the font size. */
const GLYPH = 0.56;

/** The name inside its own cabinet, over the dashed uppers: in one or two lines, smaller when it is long, only the width when it cannot fit. */
function PlanLabel({ item, font }: { item: Item; font: number }) {
  if (item.kind === "filler") return null;
  const corners = boxCorners(item.box);
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const [width, height] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const c = boxCenter(item.box);
  const [word, size] = item.name.split(/ (?=\d+$)/);
  const fitted = (lines: string[]) => Math.min(font, (width * 0.92) / (Math.max(...lines.map((l) => l.length)) * GLYPH), (height * 0.9) / (lines.length * 1.2));
  // The sink and the hob are drawn in the middle, so their name stays on one line at the front.
  const symbol = item.kind === "sink" || item.kind === "hob" || item.kind === "cooktop" || item.appliances.includes(EXTRACTOR_HOB);
  const full = symbol || !size ? [item.name] : [word, size];
  const lines = fitted(full) >= font * 0.55 ? full : [size ?? word];
  const fontSize = fitted(lines);
  const y = symbol ? c.y + height * 0.36 : c.y;
  return (
    <text fontSize={fontSize} textAnchor="middle" dominantBaseline="middle" strokeWidth={fontSize * 0.3} strokeLinejoin="round" className="pointer-events-none fill-foreground stroke-card [paint-order:stroke]">
      {lines.map((line, i) => (
        <tspan key={line} x={c.x} y={y + (i - (lines.length - 1) / 2) * fontSize * 1.15}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
