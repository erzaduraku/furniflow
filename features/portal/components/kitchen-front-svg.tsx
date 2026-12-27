import type { StoredLayout } from "@/features/furniture/layout/persistence";
import type { RoomDocument } from "@/features/rooms/types";
import { cn } from "@/lib/utils";

import { kitchenFront, type FrontUnit } from "../front-view";
import { PORTAL } from "../labels";

import { RoomPlanSvg } from "./room-plan-svg";

// The published kitchen seen from the front. The colours are the drawing's own (design F), not the materials'.

const LINE = "stroke-[#a9b0aa]";

function Unit({ unit }: { unit: FrontUnit }) {
  const { x, y, width, kind, drawers, doors, plinth } = unit;
  const front = unit.height - plinth;
  const oven = kind === "hob" ? { y: y + front * 0.14, height: front * 0.66 } : kind === "oven" ? { y: y + front * 0.38, height: Math.min(560, front * 0.3) } : null;
  return (
    <g strokeWidth={12} className={cn("fill-none", LINE)}>
      <rect x={x} y={y} width={width} height={front} className="fill-[#f4f2ec]" />
      {plinth > 0 && <rect x={x} y={y + front} width={width} height={plinth} className="fill-[#d3d5d6] stroke-none" />}
      {Array.from({ length: Math.max(0, drawers - 1) }, (_, i) => (
        <path key={i} d={`M${x} ${y + (front * (i + 1)) / drawers}h${width}`} />
      ))}
      {doors === 2 && !oven && <path d={`M${x + width / 2} ${y}v${front}`} />}
      {kind === "fridge" && <path d={`M${x} ${y + front * 0.3}h${width}`} />}
      {kind === "open" && <path d={`M${x} ${y + front / 2}h${width}`} />}
      {oven && <rect x={x + width * 0.14} y={oven.y} width={width * 0.72} height={oven.height} className="fill-[#2b2c2e] stroke-none" />}
    </g>
  );
}

export function KitchenFrontSvg({ room, layout, className }: { room: RoomDocument; layout: StoredLayout; className?: string }) {
  const front = kitchenFront(room, {
    projectId: room.projectId,
    roomId: room.id,
    cabinets: layout.cabinets.map((c) => c.cabinet),
    countertops: layout.countertops.map((t) => t.countertop),
    materialDefaults: layout.materialDefaults,
  });
  if (!front) return <RoomPlanSvg room={room} layout={layout} compact className={className} />;
  const { view, floor, units, worktops, openings } = front;
  return (
    <svg viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} preserveAspectRatio="xMidYMax meet" className={cn("bg-[#fbfaf7]", className)} role="img" aria-label={PORTAL.front}>
      {/* Wider than the view, for a frame with another shape. */}
      <rect x={view.x - view.width} y={0} width={view.width * 3} height={floor} className="fill-[#e9e4db]" />
      {openings.map((o) => (
        <g key={o.id} strokeWidth={24} className={o.window ? "fill-[#e6f0f5] stroke-[#9fb4bf]" : "fill-[#efece5] stroke-[#a9b0aa]"}>
          <rect x={o.x} y={o.y} width={o.width} height={o.height} />
          {o.window && <path d={`M${o.x + o.width / 2} ${o.y}v${o.height}`} />}
        </g>
      ))}
      {/* Behind the units: an appliance is not part of a published version, so its place stays an open shadow. */}
      {worktops.map((t) => (
        <rect key={t.x} x={t.x} y={t.y} width={t.width} height={-t.y} className="fill-[#d9d6ce]" />
      ))}
      {units.map((unit) => (
        <Unit key={unit.id} unit={unit} />
      ))}
      {worktops.map((t) => (
        <rect key={t.x} x={t.x} y={t.y - 20} width={t.width} height={t.height + 20} strokeWidth={8} className="fill-[#e3e1db] stroke-[#c3c8c2]" />
      ))}
    </svg>
  );
}
