import { WIDTH_STEP_MM } from "@/lib/templates/types";

import { isCornerUnit, TOUCH_MM, unitEnd, type Reach, type Unit, type UnitKind } from "./units";
import { gapIsMakeable } from "./widths";

/** Moves the units of one row so they fit next to each other after one of them changed. */

const LIMITS: Partial<Record<UnitKind, readonly [min: number, max: number]>> = {
  corner: [950, 1200],
  sink: [500, 1000],
  dishwasher: [600, 600],
  hob: [600, 600],
  cooktop: [800, 1000],
  fridge: [600, 600],
  oven: [600, 600],
  tall: [400, 600],
};
const ORDINARY = [300, 900] as const;
/** Widths given to a neighbour that makes room. */
export const NEIGHBOUR_MIN_MM = 300;
export const NEIGHBOUR_MAX_MM = 900;

export const widthLimits = (kind: UnitKind) => LIMITS[kind] ?? ORDINARY;
/** Narrowest and widest this very cabinet can be: a library cabinet has its own list. */
export const limitsOf = ({ kind, widths }: Pick<Unit, "kind" | "widths">): readonly [min: number, max: number] => (widths ? [Math.min(...widths), Math.max(...widths)] : widthLimits(kind));
export const canBeWide = (u: Pick<Unit, "kind" | "widths">, widthMm: number) => {
  const [min, max] = limitsOf(u);
  return u.widths ? u.widths.includes(widthMm) : widthMm >= min && widthMm <= max;
};
export const isFlexible = (u: Unit) => !isCornerUnit(u) && (u.kind === "door" || u.kind === "drawer" || u.kind === "open" || u.kind === "upper");
/** A neighbour may become this wide to take up space. */
export const canTake = (u: Unit, widthMm: number) => isFlexible(u) && (u.widths ? u.widths.includes(widthMm) : widthMm >= NEIGHBOUR_MIN_MM && widthMm <= NEIGHBOUR_MAX_MM);

/** How much narrower a neighbour gets for the missing `needMm`; a little more when its list has nothing closer and `over` allows it. */
function giveUp(u: Unit, needMm: number, over: boolean): number {
  if (!u.widths) return Math.max(0, Math.min(needMm, Math.floor((u.widthMm - NEIGHBOUR_MIN_MM) / WIDTH_STEP_MM) * WIDTH_STEP_MM));
  const steps = u.widths.map((w) => u.widthMm - w).filter((by) => by > 0);
  const within = steps.filter((by) => by <= needMm);
  return within.length ? Math.max(...within) : over && steps.length ? Math.min(...steps) : 0;
}
const touch = (a: Unit | undefined, b: Unit | undefined) => Boolean(a && b && Math.abs(unitEnd(a) - b.s) <= TOUCH_MM);

/** Neighbours the change may move: from the corner cabinet (which stays) on one side to the one on the other. */
function movable(units: Unit[], index: number, reach: Reach) {
  let first = 0;
  let last = units.length - 1;
  let { from, to, joinStart, joinEnd } = reach;
  for (let i = 0; i < units.length; i++) {
    if (i === index) continue;
    const outside = i < index ? unitEnd(units[i]) <= from + 1 : units[i].s >= to - 1;
    if (!outside && !isCornerUnit(units[i])) continue;
    if (i < index) {
      first = i + 1;
      if (!outside) [from, joinStart] = [unitEnd(units[i]), true];
    } else {
      last = i - 1;
      if (!outside) [to, joinEnd] = [units[i].s, true];
      break;
    }
  }
  return { first, last, from, to, joinStart, joinEnd };
}

/** The side of a cabinet that is pulled; the other side stays where it is as long as there is room. */
export type Edge = "left" | "right";

/**
 * The row after `units[index]` got its new width (its `s` still is the old one). Neighbours slide into free space
 * first, then the nearest door, drawer or open cabinets get narrower. Null when there is no way to make it fit.
 */
export function arrange(units: readonly Unit[], index: number, oldWidthMm: number, reach: Reach, edge?: Edge): Unit[] | null {
  const list = units.map((u) => ({ ...u }));
  const unit = list[index];
  const m = movable(list, index, reach);
  const delta = unit.widthMm - oldWidthMm;
  const oldEnd = unit.s + oldWidthMm;
  const right = list[index + 1];
  const left = list[index - 1];
  const touchesRight = (right && Math.abs(right.s - oldEnd) <= TOUCH_MM) || Math.abs(m.to - oldEnd) <= TOUCH_MM;
  const touchesLeft = touch(left, unit) || Math.abs(m.from - unit.s) <= TOUCH_MM;

  if (isCornerUnit(unit)) {
    // A corner cabinet keeps the side that stands in the corner.
    if (index === list.length - 1 && list.length > 1) unit.s = oldEnd - unit.widthMm;
  } else if (edge) {
    if (edge === "left") unit.s = delta > 0 ? Math.max(oldEnd - unit.widthMm, m.from) : oldEnd - unit.widthMm;
    if (delta < 0 && (edge === "left" ? touchesLeft : touchesRight) && !followEdge(list, index, -delta, m, edge)) {
      unit.s = oldEnd - oldWidthMm;
      closeUp(list, index, -delta, m, touchesLeft);
    }
  } else if (delta < 0 && touchesRight) {
    closeUp(list, index, -delta, m, touchesLeft);
  } else if (delta > 0 && touchesRight && !touchesLeft) {
    unit.s = Math.max(oldEnd - unit.widthMm, m.from);
  }
  return settle(list, index, m, edge);
}

/**
 * The space a pulled edge leaves: the row on that side slides after it. When its far end must stay, the first cabinet
 * that can takes the space. False when there is none; the row is then as it was.
 */
function followEdge(list: Unit[], index: number, freed: number, m: ReturnType<typeof movable>, edge: Edge): boolean {
  const dir = edge === "right" ? 1 : -1;
  if (edge === "right" ? m.joinEnd : m.joinStart) {
    const takes = (u: Unit, i: number) => (i - index) * dir > 0 && i >= m.first && i <= m.last && canTake(u, u.widthMm + freed);
    const taker = dir > 0 ? list.findIndex(takes) : list.findLastIndex(takes);
    if (taker < 0) return false;
    // A gap on the way (a door, a window) would be moved too.
    for (let i = index + dir * 2; i * dir <= taker * dir; i += dir) if (!touch(list[Math.min(i, i - dir)], list[Math.max(i, i - dir)])) return false;
    for (let i = index + dir; i !== taker; i += dir) list[i].s -= dir * freed;
    list[taker].widthMm += freed;
    if (dir > 0) list[taker].s -= freed;
    return true;
  }
  for (let i = index + dir; i >= m.first && i <= m.last; i += dir) {
    const [a, b] = dir > 0 ? [unitEnd(list[i - 1]), list[i].s] : [unitEnd(list[i]), list[i + 1].s];
    if (b - a > freed + TOUCH_MM) break;
    list[i].s -= dir * freed;
  }
  return true;
}

/** A narrower unit must not leave a hole in the row: the free side slides over, or a neighbour takes the space. */
function closeUp(list: Unit[], index: number, freed: number, m: ReturnType<typeof movable>, touchesLeft: boolean) {
  const unit = list[index];
  if (!touchesLeft) {
    unit.s += freed;
    return;
  }
  if (!m.joinEnd) {
    for (let i = index + 1; i <= m.last; i++) {
      if (list[i].s - freed > unitEnd(list[i - 1]) + TOUCH_MM) break;
      list[i].s -= freed;
    }
    return;
  }
  if (!m.joinStart) {
    unit.s += freed;
    for (let i = index - 1; i >= m.first; i--) {
      if (unitEnd(list[i]) + freed < list[i + 1].s - TOUCH_MM) break;
      list[i].s += freed;
    }
    return;
  }
  const next = list[index + 1];
  if (index + 1 <= m.last && canTake(next, next.widthMm + freed)) {
    next.s -= freed;
    next.widthMm += freed;
    return;
  }
  const previous = list[index - 1];
  if (index - 1 >= m.first && canTake(previous, previous.widthMm + freed)) {
    previous.widthMm += freed;
    unit.s += freed;
  }
}

function push(list: Unit[], index: number, m: { first: number; last: number; from: number; to: number }): number {
  const [lo, hi] = [Math.min(m.first, index), Math.max(m.last, index)];
  for (let i = index + 1; i <= hi; i++) list[i].s = Math.max(list[i].s, unitEnd(list[i - 1]));
  let limit = isCornerUnit(list[index]) ? Math.max(m.to, unitEnd(list[index])) : m.to;
  for (let i = hi; i >= lo; i--) {
    list[i].s = Math.min(list[i].s, limit - list[i].widthMm);
    limit = list[i].s;
  }
  limit = m.from;
  for (let i = lo; i <= hi; i++) {
    list[i].s = Math.max(list[i].s, limit);
    limit = unitEnd(list[i]);
  }
  return limit - m.to;
}

function settle(list: Unit[], index: number, m: { first: number; last: number; from: number; to: number }, edge?: Edge): Unit[] | null {
  const overflow = push(list, index, m);
  if (overflow <= TOUCH_MM) return list;
  let need = Math.ceil(overflow / WIDTH_STEP_MM) * WIDTH_STEP_MM;
  while (!gapIsMakeable(need - overflow)) need += WIDTH_STEP_MM;
  // The cabinets on the pulled side give way before the ones on the other side.
  const far = (i: number) => (edge && (edge === "right" ? i < index : i > index) ? list.length : 0) + Math.abs(i - index);
  const neighbours = list
    .map((u, i) => ({ u, i }))
    .filter(({ u, i }) => i !== index && i >= m.first && i <= m.last && isFlexible(u))
    .sort((a, b) => far(a.i) - far(b.i));
  for (const over of [false, true])
    for (const { u } of neighbours) {
      if (need <= 0) break;
      const take = giveUp(u, need, over);
      u.widthMm -= take;
      need -= take;
    }
  return push(list, index, m) <= TOUCH_MM ? list : null;
}
