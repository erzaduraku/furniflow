import { intervalsOverlap, type Interval } from "./run-frame";
import { TOUCH_MM, unitEnd, type Unit } from "./units";

/** Changing places in a row: the others close up behind the moved cabinets and step over doors, windows and the hood. */

/** First place at or after `s` where a width fits between the blocked stretches. */
function nextFree(s: number, widthMm: number, blocked: readonly Interval[]): number {
  let at = s;
  for (const b of [...blocked].sort((x, y) => x[0] - y[0])) if (intervalsOverlap([at, at + widthMm], b)) at = b[1];
  return at;
}

/** These cabinets already stand together from place `to` on. */
export const standAt = (units: readonly Unit[], ids: ReadonlySet<string>, to: number) => to >= 0 && units.slice(to, to + ids.size).filter((u) => ids.has(u.id)).length === ids.size;

/** Stretch of the wall the hood moved over, from its old place to its new one; null when it stayed. */
export function wayOf(before: readonly Interval[], after: readonly Interval[]): Interval | null {
  const without = (all: readonly Interval[], known: readonly Interval[]) => all.filter((a) => !known.some((b) => a[0] === b[0] && a[1] === b[1]));
  const moved = [...without(before, after), ...without(after, before)];
  if (moved.length === 0) return null;
  return [Math.min(...moved.map((b) => b[0])), Math.max(...moved.map((b) => b[1]))];
}

/** The row after the hood moved: the cabinets on its way stand on its other side now, all others stay. Null when they do not fit there as they are. */
export function passedBy(units: readonly Unit[], way: Interval, after: readonly Interval[], corners: ReadonlySet<string>): Unit[] | null {
  let s = way[0];
  const placed = units.map((u) => {
    if (!intervalsOverlap([u.s, unitEnd(u)], way)) return u;
    const next = { ...u, s: nextFree(s, u.widthMm, after) };
    s = unitEnd(next);
    return next;
  });
  return s <= way[1] + TOUCH_MM && placed.every((u, i) => u === units[i] || !corners.has(u.id)) ? placed : null;
}

/**
 * The row with `ids` standing together from place `to` on, counted in the finished row. Null when nothing changes, a
 * corner cabinet would have to move, or the row gets too long.
 */
export function reordered(units: readonly Unit[], ids: ReadonlySet<string>, to: number, blocked: readonly Interval[], lengthMm: number, corners: ReadonlySet<string>): Unit[] | null {
  const group = units.filter((u) => ids.has(u.id));
  const rest = units.filter((u) => !ids.has(u.id));
  if (group.length === 0 || to < 0 || to > rest.length) return null;
  const list = [...rest.slice(0, to), ...group, ...rest.slice(to)];
  const moved = list.flatMap((u, i) => (u === units[i] ? [] : [i]));
  if (moved.length === 0) return null;
  const [lo, hi] = [moved[0], moved[moved.length - 1]];
  if (list.slice(lo, hi + 1).some((u) => corners.has(u.id))) return null;
  let s = units[lo].s;
  const placed = list.map((u, i) => {
    if (i < lo || i > hi) return u;
    const next = { ...u, s: nextFree(s, u.widthMm, blocked) };
    s = unitEnd(next);
    return next;
  });
  return s <= (units[hi + 1]?.s ?? lengthMm) + TOUCH_MM ? placed : null;
}

/** The row in its order with every cabinet beside the blocked stretches, each as near to its place as the others let it. Null when it does not fit or a corner would have to move. */
export function stepAside(units: readonly Unit[], blocked: readonly Interval[], lengthMm: number, corners: ReadonlySet<string>): Unit[] | null {
  const toRight = (list: readonly Unit[], stops: readonly Interval[]): Unit[] | null => {
    let end = 0;
    const placed = list.map((u) => {
      const next = { ...u, s: nextFree(Math.max(end, u.s), u.widthMm, stops) };
      end = unitEnd(next);
      return next;
    });
    return end <= lengthMm + TOUCH_MM && placed.every((u, i) => u.s === list[i].s || !corners.has(u.id)) ? placed : null;
  };
  const mirrored = (u: Unit): Unit => ({ ...u, s: lengthMm - unitEnd(u) });
  const way = (list: readonly Unit[] | null) => (list ? list.reduce((sum, u, i) => sum + Math.abs(u.s - units[i].s), 0) : Infinity);
  const right = toRight(units, blocked);
  const left = toRight(units.map(mirrored).reverse(), blocked.map(([a, b]) => [lengthMm - b, lengthMm - a]))?.map(mirrored).reverse() ?? null;
  return way(left) < way(right) ? left : right;
}
