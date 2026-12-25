import type { BoardLayout } from "@/engines/manufacturing";
import { cn } from "@/lib/utils";

import type { PartEdgeBand } from "../logic/parts";

/** What the drawing needs to know about a piece: its label, whether it is highlighted and which edges are banded. */
export type SheetPiece = { label: string; own: boolean; edges: Pick<PartEdgeBand, "edge">[] };

const MARGIN = 20;

/** One sheet to scale in mm: numbered parts, the selected cabinet coloured, banded edges and hatched waste. */
export function SheetSvg({ board, trim, pieces, label, id, className }: { board: BoardLayout; trim: number; pieces: ReadonlyMap<string, SheetPiece>; label: string; id: string; className?: string }) {
  const { sheetLength: L, sheetWidth: W } = board;
  return (
    <svg viewBox={`${-MARGIN} ${-MARGIN} ${L + 2 * MARGIN} ${W + 2 * MARGIN}`} role="img" aria-label={label} className={cn("h-auto w-full", className)}>
      <defs>
        <pattern id={id} width={36} height={36} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={36} height={36} className="fill-surface-2" />
          <line x1={0} y1={0} x2={0} y2={36} className="stroke-line-strong" strokeWidth={8} />
        </pattern>
      </defs>
      <rect width={L} height={W} fill={`url(#${id})`} className="stroke-muted-2" strokeWidth={6} />
      <rect x={trim} y={trim} width={L - 2 * trim} height={W - 2 * trim} className="fill-none stroke-muted-2" strokeWidth={2} strokeDasharray="16 10" />
      {board.placements.map((p) => {
        const piece = pieces.get(p.pieceId);
        const own = piece?.own ?? false;
        const text = piece?.label ?? "";
        const size = `${p.sizeX} × ${p.sizeY}`;
        const upright = p.sizeX < 320 && p.sizeY > p.sizeX;
        const across = upright ? p.sizeX : p.sizeY;
        const along = upright ? p.sizeY : p.sizeX;
        const oneLine = across < 150 && along > across * 3;
        const font = Math.min(54, across * (oneLine ? 0.5 : 0.34), along / (oneLine ? 11 : 6));
        const cx = p.x + p.sizeX / 2;
        const cy = p.y + p.sizeY / 2;
        const inset = 8;
        return (
          <g key={p.pieceId}>
            <title>{`${text} · ${size} mm`}</title>
            <rect x={p.x} y={p.y} width={p.sizeX} height={p.sizeY} className={own ? "fill-teal-soft stroke-primary" : "fill-card stroke-line-strong"} strokeWidth={own ? 8 : 4} />
            {own &&
              piece?.edges.map(({ edge }) => {
                // L edges run along the part length, which lies across the sheet when the part is turned.
                const horizontal = edge.startsWith("L") !== p.rotated;
                const far = edge.endsWith("1");
                const x = far ? p.x + p.sizeX - inset : p.x + inset;
                const y = far ? p.y + p.sizeY - inset : p.y + inset;
                return horizontal ? (
                  <line key={edge} x1={p.x} x2={p.x + p.sizeX} y1={y} y2={y} className="stroke-attention" strokeWidth={10} />
                ) : (
                  <line key={edge} x1={x} x2={x} y1={p.y} y2={p.y + p.sizeY} className="stroke-attention" strokeWidth={10} />
                );
              })}
            <g transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined} textAnchor="middle" className="fill-foreground">
              {oneLine ? (
                <text x={cx} y={cy + font * 0.35} fontSize={font} fontWeight={600}>{`${text} · ${size}`}</text>
              ) : (
                <>
                  <text x={cx} y={cy - font * 0.1} fontSize={font} fontWeight={700}>
                    {text}
                  </text>
                  <text x={cx} y={cy + font * 0.95} fontSize={font * 0.8}>
                    {size}
                  </text>
                </>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
