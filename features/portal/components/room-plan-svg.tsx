import { boxCorners, cabinetBox, categoryOf, countertopBox } from "@/features/furniture/layout/placement";
import type { StoredLayout } from "@/features/furniture/layout/persistence";
import { add, inwardNormal, orientation, pointAlongWall, roomBounds, scale, wallOutline } from "@/features/rooms/calculations/geometry";
import type { Point, RoomDocument } from "@/features/rooms/types";

// Read-only 2D plan drawn from the same room document and layout as the editors (plan mm, y down).

const path = (points: Point[]) => `M${points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("L")}Z`;

export function RoomPlanSvg({ room, layout, compact = false, className }: { room: RoomDocument; layout: StoredLayout; compact?: boolean; className?: string }) {
  const bounds = roomBounds(room.walls);
  if (!bounds || room.walls.length < 3) {
    return <div className="flex aspect-[4/3] items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">No plan</div>;
  }
  const orient = orientation(room.walls);
  const margin = compact ? 150 : 700;
  const minX = bounds.minX - margin;
  const minY = bounds.minY - margin;
  const width = bounds.maxX - bounds.minX + margin * 2;
  const height = bounds.maxY - bounds.minY + margin * 2;
  const innerW = Math.round(Math.max(...room.walls.map((w) => w.start.x)) - Math.min(...room.walls.map((w) => w.start.x)));
  const innerH = Math.round(Math.max(...room.walls.map((w) => w.start.y)) - Math.min(...room.walls.map((w) => w.start.y)));
  const fontSize = Math.max(width, height) / 40;

  return (
    <svg
      viewBox={`${minX} ${minY} ${width} ${height}`}
      className={className ?? "h-auto w-full"}
      role="img"
      aria-label={`Floor plan of ${room.name}${compact ? "" : `, ${innerW} by ${innerH} millimetres`}`}
    >
      <rect x={minX} y={minY} width={width} height={height} className="fill-muted/40" />
      <path d={path(room.walls.map((w) => w.start))} className="fill-background" />

      {layout.countertops.map(({ countertop }) => (
        <path key={countertop.id} d={path(boxCorners(countertopBox(countertop)))} className="fill-stone-300/70 stroke-stone-500" strokeWidth={6} />
      ))}
      {layout.cabinets.map(({ cabinet }) => {
        const wall = categoryOf(cabinet.config) === "wall";
        return (
          <path
            key={cabinet.id}
            d={path(boxCorners(cabinetBox(cabinet)))}
            className={wall ? "fill-sky-200/40 stroke-sky-700" : "fill-amber-100 stroke-amber-800"}
            strokeWidth={wall ? 6 : 10}
            strokeDasharray={wall ? "40 30" : undefined}
          >
            <title>{cabinet.name}</title>
          </path>
        );
      })}

      {room.walls.map((_, i) => (
        <path key={room.walls[i].id} d={path(wallOutline(room.walls, i, orient))} className="fill-foreground/80" />
      ))}

      {room.openings.map((o) => {
        const wall = room.walls.find((w) => w.id === o.wallId);
        if (!wall) return null;
        const out = scale(inwardNormal(wall, orient || 1), -wall.thicknessMm / 2);
        const a = add(pointAlongWall(wall, o.offsetMm), out);
        const b = add(pointAlongWall(wall, o.offsetMm + o.widthMm), out);
        return (
          <g key={o.id}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-background" strokeWidth={wall.thicknessMm + 4} />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={o.type === "window" ? "stroke-sky-500" : "stroke-muted-foreground"} strokeWidth={o.type === "window" ? 30 : 8} />
          </g>
        );
      })}

      {!compact && (
        <>
          <text x={(bounds.minX + bounds.maxX) / 2} y={bounds.minY - margin / 3} textAnchor="middle" fontSize={fontSize} className="fill-muted-foreground">
            {innerW} mm
          </text>
          <text
            x={bounds.maxX + margin / 3}
            y={(bounds.minY + bounds.maxY) / 2}
            textAnchor="middle"
            fontSize={fontSize}
            className="fill-muted-foreground"
            transform={`rotate(90 ${bounds.maxX + margin / 3} ${(bounds.minY + bounds.maxY) / 2})`}
          >
            {innerH} mm
          </text>
        </>
      )}
    </svg>
  );
}
