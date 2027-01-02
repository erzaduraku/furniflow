import { describe, expect, it } from "vitest";

import { buildTodoItems, type TodoInput } from "@/features/dashboard/todo";
import { deriveJourney, describeNextStep, latestReviewStatus, nextDesignAction, stepState, type JourneyInput } from "@/features/projects/journey";
import { shownStatus } from "@/features/projects/status";
import { startProjectSchema } from "@/features/projects/schemas/start-project";
import { zonedLocalToIso } from "@/lib/format/date-sq";

const base: JourneyInput = { status: "draft", roomCount: 0, quotationStatuses: [], latestReviewStatus: null, productionStatus: null };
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
    expect(at({ latestReviewStatus: "awaiting_approval" })).toBe(3);
    expect(at({ latestReviewStatus: "approved" })).toBe(4);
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
    const journey = deriveJourney({ ...base, latestReviewStatus: "awaiting_approval" });
    expect([0, 1, 2, 3, 4, 5].map((index) => stepState(journey, index))).toEqual(["done", "done", "done", "current", "later", "later"]);
  });
});

const version = (review_number: number, status: string) => ({ review_number, status, published_at: `2026-12-1${review_number}T10:00:00Z` });
const request = (created_at: string, status = "submitted") => ({ status, created_at });

describe("the newest design version decides", () => {
  const sent = { status: "waiting_for_client_approval", roomCount: 1, quotationStatuses: ["sent"] };

  it("goes back to design when a change is requested after the offer was sent", () => {
    for (const latest of ["changes_requested", "rejected"]) expect(at({ ...sent, latestReviewStatus: latest })).toBe(1);
  });

  it("counts a request sent from the phone while the version still awaits", () => {
    const reviews = [version(1, "awaiting_approval")];
    expect(latestReviewStatus(reviews, [request("2026-12-12T09:00:00Z")])).toBe("changes_requested");
    expect(latestReviewStatus(reviews, [request("2026-12-12T09:00:00Z", "resolved")])).toBe("awaiting_approval");
    // A version published after the request answers it.
    expect(latestReviewStatus([...reviews, version(3, "awaiting_approval")], [request("2026-12-12T09:00:00Z")])).toBe("awaiting_approval");
    expect(latestReviewStatus([version(1, "approved")], [request("2026-12-12T09:00:00Z")])).toBe("approved");
  });

  it("ignores superseded versions and older approvals", () => {
    expect(latestReviewStatus([version(1, "approved"), version(2, "awaiting_approval"), version(3, "superseded")], [])).toBe("awaiting_approval");
    expect(at({ ...sent, status: "approved", latestReviewStatus: "awaiting_approval" })).toBe(3);
    expect(at({ ...sent, latestReviewStatus: "approved" })).toBe(4);
  });

  it("keeps the step of a started order or an installation", () => {
    for (const latest of ["awaiting_approval", "changes_requested"]) {
      expect(at({ status: "in_production", productionStatus: "cutting", latestReviewStatus: latest })).toBe(4);
      expect(at({ status: "in_production", productionStatus: "installation", latestReviewStatus: latest })).toBe(5);
    }
  });

  it("shows the same status as the step", () => {
    expect(shownStatus("waiting_for_client_approval", false, 1)).toBe("designing");
    expect(shownStatus("waiting_for_client_approval", false, 3)).toBe("waiting_for_client_approval");
  });
});

describe("nextDesignAction", () => {
  const facts = { isKitchen: true, furnitureCount: 4, isAdmin: true, offer: null };
  const offer = (status: string, pricingComplete: boolean) => ({ ...facts, offer: { status, pricingComplete } });

  it("asks for what is missing", () => {
    expect(nextDesignAction({ ...facts, furnitureCount: 0 })).toBe("kitchen");
    expect(nextDesignAction(facts)).toBe("create_offer");
    expect(nextDesignAction({ ...facts, isAdmin: false })).toBe("design");
    expect(nextDesignAction(offer("draft", false))).toBe("price");
    expect(nextDesignAction(offer("draft", true))).toBe("send");
    expect(nextDesignAction(offer("expired", true))).toBe("create_offer");
    expect(nextDesignAction({ ...offer("draft", true), isKitchen: false, furnitureCount: 0 })).toBe("send");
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
    expect(items[0]?.href).toBe("/projects/p1");
    expect(items[1]?.href).toBe("/projects/p2");
    expect(items[0]?.action).toBe("Krijo porosinë e prodhimit");
  });

  it("puts a design changed after approval first, linking to a new approval", () => {
    const items = buildTodoItems({
      ...empty,
      approvedWithoutOrder: [{ projectId: "p1", projectName: "Kuzhina A", decidedAt: "2026-12-16T10:00:00Z" }],
      designChanged: [{ projectId: "p2", projectName: "Kuzhina B", version: 2, decidedAt: "2026-12-15T10:00:00Z" }],
    });
    expect(items[0]).toMatchObject({ kind: "changed", href: "/projects/p2/ndryshimi", action: "Dërgo për miratim të ri" });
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
