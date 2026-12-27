import { snapValue } from "./coordinates";
import { wallLength } from "./geometry";
import { anOpening } from "../labels";
import type { Opening, Wall } from "../types";

export const MIN_OPENING_MM = 50;

export const openingEnd = (o: Pick<Opening, "offsetMm" | "widthMm">) => o.offsetMm + o.widthMm;

/** True when the opening lies completely on its wall. */
export function openingFitsWall(opening: Pick<Opening, "offsetMm" | "widthMm">, wall: Pick<Wall, "start" | "end">): boolean {
  return opening.offsetMm >= 0 && openingEnd(opening) <= Math.round(wallLength(wall)) && opening.widthMm > 0;
}

/** Openings on the same wall overlap when their intervals share more than a point. */
export function openingsOverlap(a: Opening, b: Opening): boolean {
  return a.id !== b.id && a.wallId === b.wallId && a.offsetMm < openingEnd(b) && b.offsetMm < openingEnd(a);
}

/** All overlapping pairs (each pair once). */
export function findOverlappingOpenings(openings: Opening[]): [Opening, Opening][] {
  const pairs: [Opening, Opening][] = [];
  for (let i = 0; i < openings.length; i++) {
    for (let j = i + 1; j < openings.length; j++) {
      if (openingsOverlap(openings[i], openings[j])) pairs.push([openings[i], openings[j]]);
    }
  }
  return pairs;
}

/** Offset that centres an opening of `widthMm` at `centerMm`, snapped and clamped onto the wall. */
export function centeredOffset(centerMm: number, widthMm: number, wallLengthMm: number, snapStepMm = 0): number {
  const raw = snapStepMm > 0 ? snapValue(centerMm - widthMm / 2, snapStepMm) : Math.round(centerMm - widthMm / 2);
  return Math.max(0, Math.min(Math.floor(wallLengthMm) - widthMm, raw));
}

/**
 * Why `candidate` cannot be placed (null when it can): it must fit its wall and must not overlap
 * other openings on the same wall.
 */
export function openingPlacementError(candidate: Opening, wall: Wall | undefined, openings: Opening[]): string | null {
  if (!wall) return "Hapja duhet të jetë në një mur.";
  if (candidate.widthMm < MIN_OPENING_MM) return `Hapja duhet të jetë së paku ${MIN_OPENING_MM} mm e gjerë.`;
  if (!openingFitsWall(candidate, wall)) {
    return `Nuk hyn në këtë mur (${Math.round(wallLength(wall))} mm): ${anOpening(candidate.type)} ${candidate.widthMm} mm.`;
  }
  const other = openings.find((o) => openingsOverlap(candidate, o));
  return other ? `Mbivendosen në të njëjtin mur: ${anOpening(candidate.type)} dhe ${anOpening(other.type)}.` : null;
}

/** First free offset of at least `widthMm` on a wall, preferring positions near `preferredOffset`. */
export function findFreeOffset(
  wall: Wall,
  openings: Opening[],
  widthMm: number,
  preferredOffset: number,
  ignoreId?: string,
): number | null {
  const len = Math.floor(wallLength(wall));
  const taken = openings
    .filter((o) => o.wallId === wall.id && o.id !== ignoreId)
    .map((o) => [o.offsetMm, openingEnd(o)] as const)
    .sort((a, b) => a[0] - b[0]);
  const gaps: [number, number][] = [];
  let cursor = 0;
  for (const [start, end] of taken) {
    if (start - cursor >= widthMm) gaps.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (len - cursor >= widthMm) gaps.push([cursor, len]);
  let best: number | null = null;
  for (const [start, end] of gaps) {
    const offset = Math.max(start, Math.min(end - widthMm, preferredOffset));
    if (best === null || Math.abs(offset - preferredOffset) < Math.abs(best - preferredOffset)) best = offset;
  }
  return best;
}
