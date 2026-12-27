import { describe, expect, it } from "vitest";

import { buildReel } from "@/features/walkin/camera-path";
import { AUTO_MS, MOVE_MS, moveAt, startWalk, stopAt, stopIndex, stopTime, swipedStop, walkReducer, type Walk, type WalkEvent } from "@/features/walkin/walk";

const run = (walk: Walk, ...events: WalkEvent[]) => events.reduce(walkReducer, walk);
const at = (stop: number): Walk => ({ stop, playing: false, goal: null });

describe("walking from stop to stop", () => {
  it("jumps to a dot and steps forward, never past the ends", () => {
    expect(run(at(0), { type: "jump", stop: 3 })).toEqual({ stop: 3, playing: false, goal: { stop: 3 } });
    expect(run(at(0), { type: "next" }).stop).toBe(1);
    expect(run(at(4), { type: "next" }).stop).toBe(4);
    expect(run(at(2), { type: "jump", stop: 9 }).stop).toBe(4);
    expect(run(at(2), { type: "jump", stop: -1 }).stop).toBe(0);
  });

  it("asks for a new move even when the same dot is tapped again", () => {
    const first = run(at(0), { type: "jump", stop: 2 });
    expect(run(first, { type: "jump", stop: 2 }).goal).not.toBe(first.goal);
  });

  it("follows the client's own scrolling without moving the film", () => {
    expect(run(at(1), { type: "seen", stop: 2 })).toEqual(at(2));
    expect(run(at(1), { type: "jump", stop: 4 }, { type: "seen", stop: 2 })).toEqual(at(2));
    const same = at(1);
    expect(walkReducer(same, { type: "seen", stop: 1 })).toBe(same);
  });

  it("starts at the stop of the link, or at the door", () => {
    expect(startWalk(stopIndex("counter"))).toEqual(at(2));
    expect(startWalk(stopIndex(undefined))).toEqual(at(0));
    expect(stopIndex("../x")).toBe(0);
  });

  it("walks in on a swipe up, back on a swipe down, and ignores a tap", () => {
    expect(swipedStop(1, 500, 300)).toBe(2);
    expect(swipedStop(1, 300, 500)).toBe(0);
    expect(swipedStop(0, 300, 500)).toBe(0);
    expect(swipedStop(1, 300, 310)).toBeNull();
  });
});

describe("auto-play", () => {
  const tick: WalkEvent = { type: "tick" };

  it("visits every stop once and ends at the last one", () => {
    let walk = run(at(0), { type: "play" });
    const seen = [walk.stop];
    while (walk.playing) {
      walk = walkReducer(walk, tick);
      seen.push(walk.stop);
    }
    expect(seen).toEqual([1, 2, 3, 4]);
    expect(run(walk, tick)).toBe(walk);
  });

  it("stops at any touch and stays stopped; the move under way still arrives", () => {
    const moving = run(at(0), { type: "play" }, tick);
    const stopped = run(moving, { type: "touch" });
    expect(stopped).toEqual({ stop: 2, playing: false, goal: { stop: 2 } });
    expect(stopped.goal).toBe(moving.goal);
    expect(run(stopped, tick)).toBe(stopped);
    expect(run(stopped, { type: "touch" })).toBe(stopped);
  });

  it("gives the film to a dragging finger at once", () => {
    const dragged = run(at(0), { type: "play" }, tick, { type: "drag" });
    expect(dragged).toEqual(at(2));
    expect(run(dragged, tick)).toBe(dragged);
    expect(run(dragged, { type: "drag" })).toBe(dragged);
  });

  it("ends when the client picks a dot, and begins again from the door after the last stop", () => {
    expect(run(at(0), { type: "play" }, { type: "jump", stop: 3 })).toMatchObject({ stop: 3, playing: false });
    expect(run(at(4), { type: "play" })).toMatchObject({ stop: 0, playing: true });
  });

  it("arrives at a stop before leaving for the next", () => {
    expect(MOVE_MS).toBeLessThan(AUTO_MS);
  });
});

describe("stops on the reel", () => {
  const reel = buildReel([0, 1.5, 3, 4.5, 6], 1);

  it("stands inside each hold, the first and last at the very ends", () => {
    expect(stopTime(reel, 0)).toBe(0);
    expect(stopTime(reel, 1)).toBe(2);
    expect(stopTime(reel, 4)).toBe(reel.length);
    for (let i = 0; i < 5; i++) expect(stopAt(reel, stopTime(reel, i))).toBe(i);
  });

  it("names the nearest stop on the way", () => {
    expect(stopAt(reel, 0.7)).toBe(0);
    expect(stopAt(reel, 0.8)).toBe(1);
    expect(stopAt(reel, 3.2)).toBe(1);
    expect(stopAt(reel, 3.3)).toBe(2);
    expect(stopAt(reel, 99)).toBe(4);
  });

  it("moves the film smoothly to where it was asked", () => {
    expect(moveAt(100, 500, 0)).toBe(100);
    expect(moveAt(100, 500, MOVE_MS / 2)).toBe(300);
    expect(moveAt(100, 500, MOVE_MS * 3)).toBe(500);
  });
});
