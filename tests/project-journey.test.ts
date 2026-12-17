import { describe, expect, it } from "vitest";

import { buildTodoItems, type TodoInput } from "@/features/dashboard/todo";
import { deriveJourney, describeNextStep, stepState, type JourneyInput } from "@/features/projects/journey";
import { startProjectSchema } from "@/features/projects/schemas/start-project";
import { zonedLocalToIso } from "@/lib/format/date-sq";

const base: JourneyInput = { status: "draft", roomCount: 0, quotationStatuses: [], reviewStatuses: [], productionStatus: null };
const at = (input: Partial<JourneyInput>) => deriveJourney({ ...base, ...input }).current;

describe("deriveJourney", () => {
  it("starts at measuring and moves to design once a room exists", () => {
    expect(at({})).toBe(0);
    expect(at({ roomCount: 1 })).toBe(1);
    expect(at({ status: "designing" })).toBe(1);
  });

  it("follows quotation, approval, production and installation", () => {
    expect(at({ roomCount: 1, quotationStatuses: ["draft"] })).toBe(2);
    expect(at({ roomCount: 1, quotationStatuses: ["sent"] })).toBe(3);
    expect(at({ reviewStatuses: ["awaiting_approval"] })).toBe(3);
    expect(at({ reviewStatuses: ["approved"] })).toBe(4);
    expect(at({ status: "in_production", productionStatus: "cutting" })).toBe(4);
    expect(at({ status: "in_production", productionStatus: "installation" })).toBe(5);
    expect(at({ status: "completed" })).toBe(6);
  });

  it("ignores cancelled and rejected quotations", () => {
    expect(at({ roomCount: 1, quotationStatuses: ["cancelled", "rejected"] })).toBe(1);
  });

  it("marks cancelled projects", () => {
    const journey = deriveJourney({ ...base, status: "cancelled" });
    expect(journey.cancelled).toBe(true);
    expect(stepState(journey, 0)).toBe("later");
  });

  it("gives step states", () => {
    const journey = deriveJourney({ ...base, reviewStatuses: ["awaiting_approval"] });
    expect([0, 1, 2, 3, 4, 5].map((index) => stepState(journey, index))).toEqual(["done", "done", "done", "current", "later", "later"]);
  });
});

describe("describeNextStep", () => {
  const none = { measurementAt: null, productionStageLabel: null, installationAt: null };
  it("asks for the production order once approved", () => {
    expect(describeNextStep({ current: 4, cancelled: false }, none)).toEqual({ text: "Krijo porosinë e prodhimit", tone: "attention" });
  });
  it("shows the planned measurement", () => {
    expect(describeNextStep({ current: 0, cancelled: false }, { ...none, measurementAt: "22.12.2026 · 10:00" }).text).toBe("Matja më 22.12.2026 · 10:00");
  });
});

describe("buildTodoItems", () => {
  const empty: TodoInput = { designChanged: [], approvedWithoutOrder: [], quotationsReady: [], openRequests: [], measurementsSoon: [], expiringQuotations: [] };
  it("orders rows by kind and links to the action", () => {
    const items = buildTodoItems({
      ...empty,
      measurementsSoon: [{ id: "m1", projectId: "p3", projectName: "Kuzhina C", startsAt: "2026-12-18T09:00:00Z", when: "18.12.2026 · 10:00" }],
      approvedWithoutOrder: [{ projectId: "p1", projectName: "Kuzhina A", decidedAt: "2026-12-16T10:00:00Z" }],
      openRequests: [{ id: "r1", projectId: "p2", projectName: "Dollapi B", title: "Ngjyrë tjetër", createdAt: "2026-12-17T08:00:00Z" }],
    });
    expect(items.map((item) => item.kind)).toEqual(["approved", "request", "measurement"]);
    expect(items[0]?.href).toBe("/production/new?project=p1");
    expect(items[0]?.action).toBe("Krijo porosinë e prodhimit");
  });

  it("puts a design changed after approval first, linking to a new approval", () => {
    const items = buildTodoItems({
      ...empty,
      approvedWithoutOrder: [{ projectId: "p1", projectName: "Kuzhina A", decidedAt: "2026-12-16T10:00:00Z" }],
      designChanged: [{ projectId: "p2", projectName: "Kuzhina B", version: 2, decidedAt: "2026-12-15T10:00:00Z" }],
    });
    expect(items[0]).toMatchObject({ kind: "changed", href: "/projects/p2/client", action: "Dërgo për miratim të ri" });
  });
});

describe("zonedLocalToIso", () => {
  it("converts workshop wall-clock time (winter and summer)", () => {
    expect(zonedLocalToIso("2026-12-22", "10:00")).toBe("2026-12-22T09:00:00.000Z");
    expect(zonedLocalToIso("2026-07-01", "10:00")).toBe("2026-07-01T08:00:00.000Z");
  });
  it("rejects invalid input", () => {
    expect(zonedLocalToIso("2026-13-01", "10:00")).toBeNull();
    expect(zonedLocalToIso("2026-12-22", "")).toBeNull();
  });
});

describe("startProjectSchema", () => {
  const valid = { customerId: null, firstName: "Arta", lastName: "Berisha", phone: "044123456", projectType: "kitchen", address: "Rr. Agim Ramadani 1, Prishtinë" };
  it("accepts a new customer with name and phone", () => {
    expect(startProjectSchema.safeParse(valid).success).toBe(true);
  });
  it("requires name and phone for a new customer", () => {
    const result = startProjectSchema.safeParse({ ...valid, firstName: "", phone: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(["firstName", "phone"]);
  });
  it("needs a time when a measurement date is set", () => {
    const result = startProjectSchema.safeParse({ ...valid, measurementDate: "2026-12-22" });
    expect(result.error?.issues[0]?.message).toBe("Shkruaj edhe orën e matjes.");
  });
});
