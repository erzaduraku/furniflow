import type { BoardLayout, CutPiece, CuttingSettings, FreeRect, Placement } from "../types";

/*
 * Deterministic 2D guillotine panel optimizer.
 *
 * Algorithm (heuristic, not globally optimal):
 *   1. Sort pieces: longest side desc, then area desc, then id asc (total order → same input, same layout).
 *   2. First Fit Decreasing over boards: each piece goes on the first open board that has room; a new board is opened
 *      only when no open board fits it. Pieces that do not fit an empty board are reported as unplaced.
 *   3. Within a board, Best Short Side Fit over the free rectangles (ties: long side, then y, then x) and both allowed
 *      orientations. A piece is only turned 90° when `canRotate` (grain-constrained parts never are).
 *   4. Guillotine split of the used free rectangle by the Shorter Leftover Axis rule. The kerf is removed on the cut
 *      side of every split, so neighbouring pieces are always at least one kerf apart; the trim is removed from every
 *      sheet edge before placement. Free rectangles stay disjoint, so pieces can never overlap.
 *
 * Limitations: no free-rectangle merging, no multi-stage cut ordering, no offcut reuse between projects, one sheet size
 * per material, no optimisation across materials, results can use more sheets than an exhaustive search.
 */

export type OptimizeResult = {
  boards: BoardLayout[];
  unplaced: { piece: CutPiece; reason: string }[];
};

const round3 = (v: number) => Math.round(v * 1000) / 1000;
const round1 = (v: number) => Math.round(v * 10) / 10;

type OpenBoard = { placements: Placement[]; free: FreeRect[] };
type Candidate = { rectIndex: number; sizeX: number; sizeY: number; rotated: boolean; score: [number, number, number, number] };

function better(a: Candidate["score"], b: Candidate["score"]) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

function orientations(piece: CutPiece) {
  const list = [{ sizeX: piece.length, sizeY: piece.width, rotated: false }];
  if (piece.canRotate && piece.length !== piece.width) list.push({ sizeX: piece.width, sizeY: piece.length, rotated: true });
  return list;
}

function bestFit(board: OpenBoard, piece: CutPiece): Candidate | null {
  let best: Candidate | null = null;
  board.free.forEach((r, rectIndex) => {
    for (const o of orientations(piece)) {
      if (o.sizeX > r.w || o.sizeY > r.h) continue;
      const leftX = r.w - o.sizeX;
      const leftY = r.h - o.sizeY;
      const score: Candidate["score"] = [Math.min(leftX, leftY), Math.max(leftX, leftY), r.y, r.x];
      if (!best || better(score, best.score)) best = { rectIndex, ...o, score };
    }
  });
  return best;
}

function place(board: OpenBoard, piece: CutPiece, c: Candidate, kerf: number) {
  const r = board.free[c.rectIndex];
  board.placements.push({ pieceId: piece.id, label: piece.label, x: r.x, y: r.y, sizeX: c.sizeX, sizeY: c.sizeY, rotated: c.rotated });

  const leftX = r.w - c.sizeX - kerf; // width of the strip to the right after the cut
  const leftY = r.h - c.sizeY - kerf; // height of the strip above after the cut
  // Shorter Leftover Axis: cut across the shorter leftover so the longer leftover stays one large rectangle.
  const horizontal = r.w - c.sizeX < r.h - c.sizeY;
  const right: FreeRect = { x: r.x + c.sizeX + kerf, y: r.y, w: leftX, h: horizontal ? c.sizeY : r.h };
  const top: FreeRect = { x: r.x, y: r.y + c.sizeY + kerf, w: horizontal ? r.w : c.sizeX, h: leftY };
  board.free.splice(c.rectIndex, 1, ...[right, top].filter((f) => f.w > 0 && f.h > 0));
}

export function sortPieces(pieces: CutPiece[]) {
  return [...pieces].sort(
    (a, b) =>
      Math.max(b.length, b.width) - Math.max(a.length, a.width) ||
      b.length * b.width - a.length * a.width ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export function optimizeCutting(pieces: CutPiece[], sheet: { length: number; width: number }, settings: CuttingSettings): OptimizeResult {
  const { kerfMm: kerf, trimMm: trim } = settings;
  const usable: FreeRect = { x: trim, y: trim, w: sheet.length - 2 * trim, h: sheet.width - 2 * trim };
  const boards: OpenBoard[] = [];
  const unplaced: OptimizeResult["unplaced"] = [];

  for (const piece of sortPieces(pieces)) {
    if (piece.length <= 0 || piece.width <= 0) {
      unplaced.push({ piece, reason: "Non-positive dimensions." });
      continue;
    }
    let placed = false;
    for (const board of boards) {
      const c = bestFit(board, piece);
      if (c) {
        place(board, piece, c, kerf);
        placed = true;
        break;
      }
    }
    if (placed) continue;

    const fresh: OpenBoard = { placements: [], free: usable.w > 0 && usable.h > 0 ? [{ ...usable }] : [] };
    const c = bestFit(fresh, piece);
    if (!c) {
      unplaced.push({
        piece,
        reason: piece.canRotate
          ? `Larger than the usable sheet area (${usable.w} × ${usable.h} mm).`
          : `Does not fit the usable sheet area (${usable.w} × ${usable.h} mm) without rotating against the grain.`,
      });
      continue;
    }
    place(fresh, piece, c, kerf);
    boards.push(fresh);
  }

  const boardArea = sheet.length * sheet.width;
  return {
    unplaced,
    boards: boards.map((b, index) => {
      const used = b.placements.reduce((sum, p) => sum + p.sizeX * p.sizeY, 0);
      return {
        index,
        sheetLength: sheet.length,
        sheetWidth: sheet.width,
        placements: b.placements,
        freeRects: b.free,
        boardAreaM2: round3(boardArea / 1e6),
        usedAreaM2: round3(used / 1e6),
        wasteAreaM2: round3((boardArea - used) / 1e6),
        utilizationPct: round1((used / boardArea) * 100),
      };
    }),
  };
}

/**
 * Independent check of a layout: every piece inside the trimmed sheet, at least one kerf apart from every other piece
 * (no overlap), and placed in an allowed orientation. Returns human-readable problems (empty = valid).
 */
export function verifyLayout(board: BoardLayout, settings: CuttingSettings, pieces: Map<string, CutPiece>): string[] {
  const problems: string[] = [];
  const { kerfMm: kerf, trimMm: trim } = settings;
  const ps = board.placements;
  for (const p of ps) {
    if (p.x < trim || p.y < trim || p.x + p.sizeX > board.sheetLength - trim || p.y + p.sizeY > board.sheetWidth - trim)
      problems.push(`${p.label} lies outside the trimmed sheet.`);
    const piece = pieces.get(p.pieceId);
    if (piece) {
      const expected = p.rotated ? [piece.width, piece.length] : [piece.length, piece.width];
      if (p.sizeX !== expected[0] || p.sizeY !== expected[1]) problems.push(`${p.label} has the wrong size on the sheet.`);
      if (p.rotated && !piece.canRotate) problems.push(`${p.label} is rotated against its grain restriction.`);
    }
  }
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const gapX = Math.max(b.x - (a.x + a.sizeX), a.x - (b.x + b.sizeX));
      const gapY = Math.max(b.y - (a.y + a.sizeY), a.y - (b.y + b.sizeY));
      if (gapX < kerf && gapY < kerf) problems.push(`${a.label} and ${b.label} overlap or are closer than the kerf.`);
    }
  return problems;
}
