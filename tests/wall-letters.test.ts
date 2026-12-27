import { describe, expect, it } from "vitest";

import { wallsFromPoints } from "@/features/rooms/calculations/walls";
import { wallPropertiesSchema } from "@/features/rooms/schemas/room-forms";
import { wallLetter } from "@/lib/kitchen/room-shapes";

import { idFactory } from "./helpers/kitchen-room";

const letters = (...points: [number, number][]) => {
  const walls = wallsFromPoints(points.map(([x, y]) => ({ x, y })), 100, idFactory());
  return walls.map((w) => wallLetter(walls, w.id)).join("");
};

describe("wall letters", () => {
  it("A is on top, B left, C at the bottom and D right, wherever the drawing started", () => {
    expect(letters([0, 0], [3000, 0], [3000, 2000], [0, 2000])).toBe("ADCB");
    expect(letters([3000, 2000], [0, 2000], [0, 0], [3000, 0])).toBe("CBAD");
    expect(letters([0, 0], [0, 2000], [3000, 2000], [3000, 0])).toBe("BCDA");
  });

  it("stay the same when a corner moves a little", () => {
    expect(letters([0, 0], [3000, 0], [3005, 2000], [0, 2000])).toBe("ADCB");
  });

  it("can't be typed as a name", () => {
    const wall = { lengthMm: 3000, thicknessMm: 100, heightMm: null, startX: 0, startY: 0, endX: 3000, endY: 0 };
    expect(wallPropertiesSchema.safeParse({ ...wall, name: "Muri D" }).success).toBe(false);
    expect(wallPropertiesSchema.parse({ ...wall, name: "" }).name).toBeNull();
  });
});
