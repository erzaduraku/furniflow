import { intervalsOverlap, type Interval } from "./run-frame";
import { TOUCH_MM, unitEnd, type Unit } from "./units";

/** Changing places in a row: the others close up behind the moved cabinets and step over doors, windows and the hood. */

/** First place at or after `s` where a width fits between the blocked stretches. */
function nextFree(s: number, widthMm: number, blocked: readonly Interval[]): number {
  let at = s;
  for (const b of [...blocked].sort((x, y) => x[0] - y[0])) if (intervalsOverlap([at, at + widthMm], b)) at = b[1];
  return at;
}

/**
 * The row with `ids` standing together from place `to` on, counted in the finished row. Null when nothing changes, a
 * corner cabinet would have to move, or the row gets too long.
 */
export function reordered(units: readonly Unit[], ids: ReadonlySet<string>, to: number, blocked: readonly Interval[], lengthMm: number): Unit[] | null {
  const group = units.filter((u) => ids.has(u.id));
  const rest = units.filter((u) => !ids.has(u.id));
  if (group.length === 0 || to < 0 || to > rest.length) return null;
  const list = [...rest.slice(0, to), ...group, ...rest.slice(to)];
  const moved = list.flatMap((u, i) => (u === units[i] ? [] : [i]));
  if (moved.length === 0) return null;
  const [lo, hi] = [moved[0], moved[moved.length - 1]];
  if (list.slice(lo, hi + 1).some((u) => u.kind === "corner")) return null;
  let s = units[lo].s;
  const placed = list.map((u, i) => {
    if (i < lo || i > hi) return u;
    const next = { ...u, s: nextFree(s, u.widthMm, blocked) };
    s = unitEnd(next);
    return next;
  });
  return s <= (units[hi + 1]?.s ?? lengthMm) + TOUCH_MM ? placed : null;
}
