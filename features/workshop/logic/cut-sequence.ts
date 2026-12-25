import type { BoardLayout, Placement } from "@/engines/manufacturing";

/*
 * Reads the order of saw cuts back from a guillotine layout. Every cut goes through the whole remaining panel. The
 * first level (rips along the sheet when possible) gives the strips; each strip is then cut into its parts.
 */

export type CutAxis = "rip" | "cross";
export type Cut = {
  nr: number;
  /** rip = along the sheet length, cross = across it. */
  axis: CutAxis;
  /** Fence setting: size of the panel cut off, from the panel's own edge. */
  size: number;
  /** Position of the cut from the sheet's corner. */
  at: number;
  /** Strip being cut; null for the first-level cuts that make the strips. */
  strip: number | null;
};
export type StripPart = { pieceId: string; sizeX: number; sizeY: number };
/** One panel cut into pieces along one axis. A piece with several ids is cut again in a later step; no ids = offcut. */
export type StripStep = { axis: CutAxis; ids: string[]; pieces: { ids: string[]; size: number }[] };
export type CutStrip = { nr: number; axis: CutAxis; size: number; parts: StripPart[]; steps: StripStep[] };
export type CutSequence = { strips: CutStrip[]; cuts: Cut[] };

type Region = { x: number; y: number; w: number; h: number };
type Split = { axis: CutAxis; at: number; size: number; first: Placement[]; firstRegion: Region; rest: Placement[]; restRegion: Region };

/** Tolerance for the sums of decimal kerfs and trims. */
const EPS = 0.01;
const mm = (v: number) => Math.round(v * 10) / 10;

/** First valid cut along one axis: it passes between parts, never through one. */
function findCut(axis: CutAxis, r: Region, parts: Placement[], kerf: number): Split | null {
  const lo = (p: Placement) => (axis === "rip" ? p.y : p.x);
  const hi = (p: Placement) => (axis === "rip" ? p.y + p.sizeY : p.x + p.sizeX);
  const start = axis === "rip" ? r.y : r.x;
  const end = axis === "rip" ? r.y + r.h : r.x + r.w;
  const candidates = [...new Set(parts.flatMap((p) => [hi(p), lo(p) - kerf]))].filter((c) => c > start + EPS && c < end - EPS).sort((a, b) => a - b);
  for (const at of candidates) {
    if (!parts.every((p) => hi(p) <= at + EPS || lo(p) >= at + kerf - EPS)) continue;
    const size = at - start;
    const left = Math.max(0, end - at - kerf);
    return {
      axis,
      at,
      size,
      first: parts.filter((p) => hi(p) <= at + EPS),
      firstRegion: axis === "rip" ? { ...r, h: size } : { ...r, w: size },
      rest: parts.filter((p) => hi(p) > at + EPS),
      restRegion: axis === "rip" ? { ...r, y: at + kerf, h: left } : { ...r, x: at + kerf, w: left },
    };
  }
  return null;
}

export function cutSequence(board: Pick<BoardLayout, "sheetLength" | "sheetWidth" | "placements">, settings: { kerf: number; trim: number }): CutSequence {
  const { kerf, trim } = settings;
  const cuts: Cut[] = [];
  const strips: CutStrip[] = [];
  const regions: { region: Region; parts: Placement[] }[] = [];
  const add = (s: Split, strip: number | null) => cuts.push({ nr: cuts.length + 1, axis: s.axis, size: mm(s.size), at: mm(s.at), strip });

  // First level: rips over the full sheet; cross cuts only when no rip is possible.
  let region: Region = { x: trim, y: trim, w: board.sheetLength - 2 * trim, h: board.sheetWidth - 2 * trim };
  let parts = board.placements;
  const axis: CutAxis = findCut("rip", region, parts, kerf) || !findCut("cross", region, parts, kerf) ? "rip" : "cross";
  while (parts.length) {
    const s = findCut(axis, region, parts, kerf);
    if (s) add(s, null);
    const taken = s ? s.first : parts;
    const own = s ? s.firstRegion : region;
    // An empty offcut before the first part is a cut, not a strip.
    if (taken.length) {
      strips.push({ nr: strips.length + 1, axis, size: mm(axis === "rip" ? own.h : own.w), parts: [], steps: [] });
      regions.push({ region: own, parts: taken });
    }
    if (!s) break;
    parts = s.rest;
    region = s.restRegion;
  }

  // Then every strip, across first, until each panel is one part. A panel is cut completely along one axis before its
  // pieces are turned for the next cut.
  const turn = (a: CutAxis): CutAxis => (a === "rip" ? "cross" : "rip");
  const cutPanel = (r: Region, list: Placement[], strip: number, prefer: CutAxis) => {
    const along = [prefer, turn(prefer)].find((a) => findCut(a, r, list, kerf));
    if (!along) {
      for (const p of list) strips[strip - 1].parts.push({ pieceId: p.pieceId, sizeX: p.sizeX, sizeY: p.sizeY });
      return;
    }
    const step: StripStep = { axis: along, ids: list.map((p) => p.pieceId), pieces: [] };
    strips[strip - 1].steps.push(step);
    const panels: { region: Region; parts: Placement[] }[] = [];
    let rest = r;
    let left = list;
    while (left.length) {
      const s = findCut(along, rest, left, kerf);
      if (s) add(s, strip);
      const panel = s ? { region: s.firstRegion, parts: s.first } : { region: rest, parts: left };
      step.pieces.push({ ids: panel.parts.map((p) => p.pieceId), size: mm(along === "rip" ? panel.region.h : panel.region.w) });
      if (panel.parts.length) panels.push(panel);
      if (!s) break;
      left = s.rest;
      rest = s.restRegion;
    }
    for (const p of panels) cutPanel(p.region, p.parts, strip, turn(along));
  };
  regions.forEach(({ region: r, parts: list }, i) => cutPanel(r, list, i + 1, axis === "rip" ? "cross" : "rip"));
  return { strips, cuts };
}
