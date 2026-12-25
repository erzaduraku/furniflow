import type { BoardLayout, CutPiece, Placement } from "@/engines/manufacturing";

/*
 * Guillotine strip packing for the panel saw: a sheet is ripped into strips along its length, every strip is cross-cut
 * into columns, and smaller parts are stacked inside a column. Deterministic: the same parts always give the same
 * sheets. Several orderings are tried and the one with the fewest sheets (then the emptiest last sheet) wins.
 */

export type NestPiece = Pick<CutPiece, "id" | "label" | "length" | "width" | "canRotate">;
export type NestOptions = { sheet: { length: number; width: number }; kerf: number; trim: number; grainLocked: boolean };
export type NestResult = { boards: BoardLayout[]; unplaced: NestPiece[] };

export const DEFAULT_NEST_OPTIONS: NestOptions = { sheet: { length: 2800, width: 2070 }, kerf: 4, trim: 10, grainLocked: true };

type Size = { sizeX: number; sizeY: number; rotated: boolean };
type Column = { x: number; width: number; usedY: number };
type Strip = { y: number; height: number; usedX: number; columns: Column[] };
type Sheet = { strips: Strip[]; usedY: number; placements: Placement[] };
type Preference = "lying" | "standing";
type Order = "height" | "area";

const round3 = (v: number) => Math.round(v * 1000) / 1000;
const round1 = (v: number) => Math.round(v * 10) / 10;

function pack(pieces: NestPiece[], { sheet, kerf, trim, grainLocked }: NestOptions, preference: Preference, order: Order) {
  const W = sheet.length - 2 * trim;
  const H = sheet.width - 2 * trim;
  const sheets: Sheet[] = [];
  const unplaced: NestPiece[] = [];

  /** Allowed orientations that fit an empty sheet, the preferred one first. */
  const orientations = (p: NestPiece): Size[] => {
    const list: Size[] = [{ sizeX: p.length, sizeY: p.width, rotated: false }];
    if ((p.canRotate || !grainLocked) && p.length !== p.width) list.push({ sizeX: p.width, sizeY: p.length, rotated: true });
    return list
      .filter((o) => o.sizeX > 0 && o.sizeY > 0 && o.sizeX <= W && o.sizeY <= H)
      .sort((a, b) => (preference === "lying" ? a.sizeY - b.sizeY : b.sizeY - a.sizeY));
  };

  const items = pieces.map((piece) => ({ piece, options: orientations(piece) }));
  items.sort((a, b) => {
    const ha = a.options[0]?.sizeY ?? 0;
    const hb = b.options[0]?.sizeY ?? 0;
    const area = b.piece.length * b.piece.width - a.piece.length * a.piece.width;
    return (order === "height" ? hb - ha || area : area || hb - ha) || (a.piece.id < b.piece.id ? -1 : a.piece.id > b.piece.id ? 1 : 0);
  });

  const put = (s: Sheet, piece: NestPiece, o: Size, x: number, y: number) =>
    s.placements.push({ pieceId: piece.id, label: piece.label, x: trim + x, y: trim + y, ...o });

  /** Best place in the strips already opened on a sheet: least lost height, then least lost width. */
  const placeInSheet = (s: Sheet, piece: NestPiece, options: Size[]) => {
    let best: { score: number; apply: () => void } | null = null;
    const offer = (score: number, apply: () => void) => {
      if (!best || score < best.score) best = { score, apply };
    };
    for (const o of options)
      for (const strip of s.strips) {
        for (const c of strip.columns) {
          const y = c.usedY + kerf;
          if (o.sizeX <= c.width && y + o.sizeY <= strip.height)
            offer((c.width - o.sizeX) * o.sizeY, () => {
              put(s, piece, o, c.x, strip.y + y);
              c.usedY = y + o.sizeY;
            });
        }
        const x = strip.columns.length ? strip.usedX + kerf : 0;
        if (o.sizeY <= strip.height && x + o.sizeX <= W)
          offer((strip.height - o.sizeY) * o.sizeX, () => {
            put(s, piece, o, x, strip.y);
            strip.columns.push({ x, width: o.sizeX, usedY: o.sizeY });
            strip.usedX = x + o.sizeX;
          });
      }
    (best as { apply: () => void } | null)?.apply();
    return best !== null;
  };

  const openStrip = (s: Sheet, piece: NestPiece, options: Size[]) => {
    const y = s.strips.length ? s.usedY + kerf : 0;
    const o = options.find((x) => y + x.sizeY <= H);
    if (!o) return false;
    s.strips.push({ y, height: o.sizeY, usedX: o.sizeX, columns: [{ x: 0, width: o.sizeX, usedY: o.sizeY }] });
    s.usedY = y + o.sizeY;
    put(s, piece, o, 0, y);
    return true;
  };

  for (const { piece, options } of items) {
    if (!options.length) {
      unplaced.push(piece);
      continue;
    }
    if (sheets.some((s) => placeInSheet(s, piece, options) || openStrip(s, piece, options))) continue;
    const fresh: Sheet = { strips: [], usedY: 0, placements: [] };
    openStrip(fresh, piece, options);
    sheets.push(fresh);
  }
  return { sheets, unplaced };
}

const usedArea = (s: Sheet) => s.placements.reduce((sum, p) => sum + p.sizeX * p.sizeY, 0);

export function nestSheets(pieces: NestPiece[], options: Partial<NestOptions> = {}): NestResult {
  const o = { ...DEFAULT_NEST_OPTIONS, ...options };
  const attempts = (["lying", "standing"] as const).flatMap((preference) => (["height", "area"] as const).map((order) => pack(pieces, o, preference, order)));
  const last = (s: Sheet[]) => (s.length ? usedArea(s[s.length - 1]) : 0);
  const best = attempts.reduce((a, b) => (b.sheets.length < a.sheets.length || (b.sheets.length === a.sheets.length && last(b.sheets) < last(a.sheets)) ? b : a));

  const area = o.sheet.length * o.sheet.width;
  return {
    unplaced: best.unplaced,
    boards: best.sheets.map((s, index) => {
      const used = usedArea(s);
      return {
        index,
        sheetLength: o.sheet.length,
        sheetWidth: o.sheet.width,
        placements: s.placements,
        freeRects: [],
        boardAreaM2: round3(area / 1e6),
        usedAreaM2: round3(used / 1e6),
        wasteAreaM2: round3((area - used) / 1e6),
        utilizationPct: round1((used / area) * 100),
      };
    }),
  };
}
