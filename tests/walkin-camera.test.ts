import { describe, expect, it } from "vitest";

import { buildReel, FILM_FRAMES, filmTimeAt, poseAt, stopFrames, stopOpacity } from "@/features/walkin/camera-path";
import type { Stop } from "@/features/walkin/stops";
import { STOP_KEYS } from "@/features/walkin/types";

const stops: Stop[] = STOP_KEYS.map((key, i) => ({ key, eye: { x: i * 1000, y: 0 }, eyeHeightMm: 1600, look: { x: i * 1000, y: 1000 }, lookHeightMm: 900, fov: 60 + i }));

describe("walk-in timing", () => {
  it("stands exactly on each stop at its frame, first and last frame included", () => {
    const frames = stopFrames(stops.length);
    expect(frames).toEqual([0, 37, 75, 112, FILM_FRAMES - 1]);
    frames.forEach((frame, i) => expect(poseAt(frame, stops, [])).toMatchObject({ eye: stops[i].eye, fov: stops[i].fov }));
  });

  it("eases between stops and follows waypoints", () => {
    expect(poseAt(2, stops, []).eye.x).toBeLessThan((1000 * 2) / 37);
    const detour = [[{ x: 500, y: 500 }]];
    expect(poseAt(18.5, stops, detour).eye).toMatchObject({ x: 500, y: 500 });
  });

  it("holds the film at every stop while its labels show, and plays back the same way", () => {
    const reel = buildReel([0, 1.5, 3, 4.5, 6], 1);
    expect(reel.length).toBe(11);
    expect(filmTimeAt(reel, 0.5)).toBe(0);
    expect(filmTimeAt(reel, 1.75)).toBeCloseTo(0.75);
    expect(filmTimeAt(reel, 3)).toBe(1.5);
    expect(filmTimeAt(reel, 99)).toBe(6);
    expect(stopOpacity(reel, 0, 0)).toBe(1);
    expect(stopOpacity(reel, 1, 3)).toBe(1);
    expect(stopOpacity(reel, 1, 0)).toBe(0);
    expect(stopOpacity(reel, 1, 6)).toBe(0);
    expect(stopOpacity(reel, 4, 11)).toBe(1);
  });
});
