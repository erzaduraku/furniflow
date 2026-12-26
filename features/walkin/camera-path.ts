/*
 * Timing (pure). The film is one move through the five stops, ~6 s at 25 fps. On the portal, scroll sets a "reel"
 * time that holds the film still at every stop while its labels show (the skill's reel → film table).
 */

import type { Point } from "@/features/rooms/types";

import type { Pose, Stop } from "./stops";

export const FILM_FPS = 25;
export const FILM_FRAMES = 150;
/** Seconds of scrolling the film stands still at a stop. */
export const HOLD_SECONDS = 1.2;
const FADE_SECONDS = 0.3;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** The film frame of each stop, evenly spread, first and last frame included. */
export const stopFrames = (stops: number, frames = FILM_FRAMES) => Array.from({ length: stops }, (_, i) => Math.round((i * (frames - 1)) / (stops - 1)));

function alongPath(points: Point[], t: number): Point {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let left = lengths.reduce((a, b) => a + b, 0) * t;
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] > 0 ? clamp(left / lengths[i]) : 1;
      return { x: mix(points[i].x, points[i + 1].x, k), y: mix(points[i].y, points[i + 1].y, k) };
    }
    left -= lengths[i];
  }
  return points[0];
}

/** Camera at a film frame: eased moves between stops, along `routes[k]` waypoints from stop k to k+1. */
export function poseAt(frame: number, stops: Stop[], routes: Point[][], frames = FILM_FRAMES): Pose {
  const at = stopFrames(stops.length, frames);
  let k = 0;
  while (k < stops.length - 2 && frame > at[k + 1]) k++;
  const a = stops[k];
  const b = stops[k + 1];
  const t = easeInOut(clamp((frame - at[k]) / (at[k + 1] - at[k])));
  return {
    eye: alongPath([a.eye, ...(routes[k] ?? []), b.eye], t),
    eyeHeightMm: mix(a.eyeHeightMm, b.eyeHeightMm, t),
    look: { x: mix(a.look.x, b.look.x, t), y: mix(a.look.y, b.look.y, t) },
    lookHeightMm: mix(a.lookHeightMm, b.lookHeightMm, t),
    fov: mix(a.fov, b.fov, t),
  };
}

export type Reel = {
  /** [reel seconds, film seconds] */
  keys: [number, number][];
  /** When the film stands at each stop, in reel seconds. */
  holds: [number, number][];
  length: number;
};

export function buildReel(stopTimes: number[], hold = HOLD_SECONDS): Reel {
  const keys: [number, number][] = [];
  const holds: [number, number][] = [];
  let reel = 0;
  stopTimes.forEach((film, i) => {
    reel += i > 0 ? film - stopTimes[i - 1] : 0;
    keys.push([reel, film], [reel + hold, film]);
    holds.push([reel, reel + hold]);
    reel += hold;
  });
  return { keys, holds, length: reel };
}

export function filmTimeAt(reel: Reel, time: number): number {
  const { keys } = reel;
  for (let i = 1; i < keys.length; i++) {
    const [t0, f0] = keys[i - 1];
    const [t1, f1] = keys[i];
    if (time <= t1) return mix(f0, f1, clamp((time - t0) / Math.max(t1 - t0, 1e-6)));
  }
  return keys.at(-1)![1];
}

/** 0..1: how visible the labels of stop `index` are. The first is there from the start, the last stays to the end. */
export function stopOpacity(reel: Reel, index: number, time: number): number {
  const [from, to] = reel.holds[index];
  const fadeIn = index === 0 ? 1 : clamp((time - (from - FADE_SECONDS)) / FADE_SECONDS);
  const fadeOut = index === reel.holds.length - 1 ? 0 : clamp((time - to) / FADE_SECONDS);
  return fadeIn * (1 - fadeOut);
}
