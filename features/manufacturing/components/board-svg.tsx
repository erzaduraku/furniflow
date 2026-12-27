import type { BoardLayout } from "@/engines/manufacturing";
import { cn } from "@/lib/utils";

import { pieceLabel } from "../engine-text";

/**
 * One sheet drawn to scale in mm (SVG viewBox = sheet size): trim margin, offcuts (free rectangles), kerf gaps (the
 * board colour showing between parts) and parts with label and size. Presentational; usable on screen and in print.
 */
export function BoardSvg({
  board,
  trimMm,
  selectedId,
  onSelect,
  className,
}: {
  board: BoardLayout;
  trimMm: number;
  selectedId?: string | null;
  onSelect?: (pieceId: string) => void;
  className?: string;
}) {
  const L = board.sheetLength;
  const W = board.sheetWidth;
  const font = Math.max(18, Math.min(L, W) / 40);
  return (
    <svg viewBox={`-2 -2 ${L + 4} ${W + 4}`} className={cn("h-auto w-full", className)} role="img" aria-label={`Pllaka ${board.index + 1}: ${L} × ${W} mm`}>
      {/* Sheet; what stays visible between parts is kerf or trim. */}
      <rect x={0} y={0} width={L} height={W} className="fill-amber-100 stroke-foreground" strokeWidth={3} />
      <rect x={trimMm} y={trimMm} width={L - 2 * trimMm} height={W - 2 * trimMm} className="fill-none stroke-amber-500" strokeWidth={2} strokeDasharray="12 8" />
      {board.freeRects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} className="fill-[url(#waste)] stroke-amber-400" strokeWidth={1} />
      ))}
      <defs>
        <pattern id="waste" width={24} height={24} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={24} height={24} className="fill-amber-50" />
          <line x1={0} y1={0} x2={0} y2={24} className="stroke-amber-300" strokeWidth={4} />
        </pattern>
      </defs>
      {board.placements.map((p) => {
        const selected = p.pieceId === selectedId;
        const label = pieceLabel(p.label);
        const small = p.sizeX < font * 6 || p.sizeY < font * 2.4;
        return (
          <g
            key={p.pieceId}
            onClick={onSelect ? () => onSelect(p.pieceId) : undefined}
            className={onSelect ? "cursor-pointer" : undefined}
            role={onSelect ? "button" : undefined}
            aria-label={onSelect ? `${label}, ${p.sizeX} × ${p.sizeY} mm` : undefined}
          >
            <rect
              x={p.x}
              y={p.y}
              width={p.sizeX}
              height={p.sizeY}
              className={cn(selected ? "fill-primary/40 stroke-primary" : "fill-sky-100 stroke-sky-700", "print:fill-white")}
              strokeWidth={selected ? 6 : 2}
            />
            <title>{`${label}\n${p.sizeX} × ${p.sizeY} mm${p.rotated ? " (e rrotulluar)" : ""}`}</title>
            {!small && (
              <>
                <text x={p.x + p.sizeX / 2} y={p.y + p.sizeY / 2 - font * 0.2} textAnchor="middle" fontSize={font} className="fill-foreground">
                  {label.length > p.sizeX / (font * 0.55) ? `${label.slice(0, Math.max(3, Math.floor(p.sizeX / (font * 0.55)) - 1))}…` : label}
                </text>
                <text x={p.x + p.sizeX / 2} y={p.y + p.sizeY / 2 + font * 1.1} textAnchor="middle" fontSize={font * 0.85} className="fill-muted-foreground">
                  {p.sizeX} × {p.sizeY}
                  {p.rotated ? " ↻" : ""}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
