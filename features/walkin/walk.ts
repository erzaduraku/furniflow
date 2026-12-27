/*
 * Moving through the five stops (pure). The film and the stills share this state; the film also turns a stop into a
 * place on its reel and back.
 */

import { clamp, easeInOut, type Reel } from "./camera-path";
import { STOP_KEYS } from "./types";

/** "ose luaje vetë": one stop every two seconds, of which the move itself takes a part. */
export const AUTO_MS = 2000;
export const MOVE_MS = 1200;
/** A finger that moved less than this only tapped. */
const SWIPE_PX = 40;

const LAST = STOP_KEYS.length - 1;

export type Walk = {
  stop: number;
  playing: boolean;
  /** Where the player itself takes the client; null once the client's own finger moves the film. */
  goal: { stop: number } | null;
};

export type WalkEvent =
  | { type: "jump"; stop: number }
  | { type: "next" }
  | { type: "play" }
  | { type: "tick" }
  /** A finger or key went down: auto-play ends, a move already begun still arrives at its stop. */
  | { type: "touch" }
  /** The client drags the film. */
  | { type: "drag" }
  /** The client dragged the film to this stop. */
  | { type: "seen"; stop: number };

export const startWalk = (stop = 0): Walk => ({ stop: clamp(stop, 0, LAST), playing: false, goal: null });

const goTo = (stop: number, playing = false): Walk => {
  const to = clamp(Math.round(stop), 0, LAST);
  return { stop: to, playing: playing && to < LAST, goal: { stop: to } };
};

export function walkReducer(walk: Walk, event: WalkEvent): Walk {
  switch (event.type) {
    case "jump":
      return goTo(event.stop);
    case "next":
      return goTo(walk.stop + 1);
    case "play":
      return goTo(walk.stop === LAST ? 0 : walk.stop + 1, true);
    case "tick":
      return walk.playing ? goTo(walk.stop + 1, true) : walk;
    case "touch":
      return walk.playing ? { ...walk, playing: false } : walk;
    case "drag":
      return walk.playing || walk.goal ? { ...walk, playing: false, goal: null } : walk;
    case "seen":
      return walk.stop === event.stop && !walk.goal ? walk : { ...walk, stop: event.stop, goal: null };
  }
}

/** `?ndalesa=counter` → 2; anything else is the first stop. */
export const stopIndex = (value: unknown): number => Math.max(0, (STOP_KEYS as readonly unknown[]).indexOf(value));

/** Up walks in, down walks back; null when the finger only tapped. */
export function swipedStop(stop: number, fromY: number, toY: number): number | null {
  if (Math.abs(fromY - toY) < SWIPE_PX) return null;
  return clamp(stop + (fromY > toY ? 1 : -1), 0, LAST);
}

/** Reel time at which the film stands on a stop: the first and last at the very ends, the others mid-hold. */
export function stopTime(reel: Reel, stop: number): number {
  if (stop <= 0) return 0;
  if (stop >= reel.holds.length - 1) return reel.length;
  const [from, to] = reel.holds[stop];
  return (from + to) / 2;
}

/** The stop the film stands on at a reel time, or the nearest one on the way. */
export function stopAt(reel: Reel, time: number): number {
  const distance = ([from, to]: [number, number]) => Math.max(from - time, time - to, 0);
  return reel.holds.reduce((best, hold, i) => (distance(hold) < distance(reel.holds[best]) ? i : best), 0);
}

/** Scroll position of a move of the player's own, `ms` after it began. */
export const moveAt = (from: number, to: number, ms: number): number => from + (to - from) * easeInOut(clamp(ms / MOVE_MS));
