import { describe, expect, it } from "vitest";

import { addDays, addMonths, isDayKey, mondayOf, monthGrid, moveToDay, weekDays } from "@/features/calendar/dates";
import { buildHubSteps, kitchenShapeOf, roomSize, type HubFacts } from "@/features/projects/hub";
import { deriveJourney } from "@/features/projects/journey";
import { zonedLocalToIso } from "@/lib/format/date-sq";

describe("calendar dates", () => {
  it("validates day keys", () => {
    expect(isDayKey("2026-12-17")).toBe(true);
    expect(isDayKey("2026-02-30")).toBe(false);
    expect(isDayKey("17.12.2026")).toBe(false);
  });

  it("builds Monday-first weeks across month and year ends", () => {
    expect(mondayOf("2026-12-17")).toBe("2026-12-14");
    expect(weekDays("2026-12-31")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("builds a six-week month grid and steps months", () => {
    const grid = monthGrid("2026-12-17");
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-11-30");
    expect(addMonths("2026-12-17", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
  });

  it("moves an appointment to another day keeping local time and duration (across DST)", () => {
    const moved = moveToDay("10:00", 90 * 60_000, "2027-03-29", zonedLocalToIso);
    expect(moved).toEqual({ startsAt: "2027-03-29T08:00:00.000Z", endsAt: "2027-03-29T09:30:00.000Z" });
  });
});

describe("project hub steps", () => {
  const facts: HubFacts = {
    projectId: "p1",
    isAdmin: true,
    isKitchen: true,
    rooms: [{ id: "r1", name: "Kuzhina", roomType: "kitchen", cabinetCount: 11, ceilingMm: 2600, widthMm: 3200, depthMm: 2450 }],
    furnitureCount: 11,
    measurementAt: null,
    quotation: { id: "q1", number: "Q26-0012", version: 2, total: "4 250,00 €" },
    latestReview: { number: 2, status: "approved", publishedAt: "2026-12-15T10:00:00Z", decidedAt: "2026-12-16T10:00:00Z" },
    order: null,
    installationAt: null,
  };

  it("summarises each step and marks production as current after approval", () => {
    const journey = deriveJourney({ status: "approved", roomCount: 1, quotationStatuses: ["accepted"], latestReviewStatus: "approved", productionStatus: null });
    const steps = buildHubSteps(journey, facts);
    expect(steps.map((step) => step.state)).toEqual(["done", "done", "done", "done", "current", "later"]);
    expect(steps[0]?.summary).toBe("3.20 × 2.45 m · tavani 2.60");
    expect(steps[1]?.summary).toBe("11 njësi · 3D");
    expect(steps[1]?.href).toBe("/projects/p1/kitchen/r1/rregullo");
    expect(steps[2]?.summary).toBe("Q26-0012 · v2 · 4 250,00 €");
    expect(steps[3]?.summary).toBe("Miratuar nga klienti · 16.12.2026");
    expect(steps[4]?.summary).toBe("Hapi i tanishëm");
  });

  it("hides quotation links from employees", () => {
    const journey = deriveJourney({ status: "designing", roomCount: 1, quotationStatuses: [], latestReviewStatus: null, productionStatus: null });
    const steps = buildHubSteps(journey, { ...facts, isAdmin: false, quotation: null, latestReview: null });
    expect(steps[2]?.href).toBeNull();
  });

  it("measures the room from its walls", () => {
    expect(roomSize([
      { start_x_mm: 0, start_y_mm: 0, end_x_mm: 3200, end_y_mm: 0 },
      { start_x_mm: 3200, start_y_mm: 0, end_x_mm: 3200, end_y_mm: 2450 },
    ])).toEqual({ widthMm: 3200, depthMm: 2450 });
  });
});

describe("kitchenShapeOf", () => {
  it("names the kitchen from the directions its floor cabinets face", () => {
    expect([[], [0, 0], [0, 90], [0, 270, 90], [0, 180], [360, -90]].map(kitchenShapeOf)).toEqual([null, "row", "l", "u", "island", "l"]);
  });
});
