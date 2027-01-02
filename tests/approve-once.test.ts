import { describe, expect, it } from "vitest";

import { buildTodoItems, type TodoInput } from "@/features/dashboard/todo";
import { approvalBlock, boxPoint, calendarFile, isSigned, orderProgress, SIGNATURE_MAX, SIGNATURE_PATTERN, signaturePath, type OrderFacts } from "@/features/portal/approval";
import { deriveJourney } from "@/features/projects/journey";

describe("the signature", () => {
  const stroke = Array.from({ length: 12 }, (_, i) => ({ x: i * 3, y: 10 }));

  it("is stored in the units of its box, as the database allows", () => {
    expect(boxPoint({ x: 175, y: 200 }, { width: 350, height: 96 })).toEqual({ x: 150, y: 96 });
    const path = signaturePath([stroke, [{ x: 1, y: 2 }]]);
    expect(path.startsWith("M0 10 L3 10")).toBe(true);
    expect(path.endsWith(" M1 2")).toBe(true);
    expect(path).toMatch(SIGNATURE_PATTERN);
  });

  it("needs more than a dot, and never grows past the limit", () => {
    expect(isSigned([[{ x: 1, y: 1 }]])).toBe(false);
    expect(isSigned([stroke])).toBe(true);
    expect(signaturePath([Array.from({ length: 9000 }, () => ({ x: 299, y: 95 }))]).length).toBeLessThanOrEqual(SIGNATURE_MAX);
  });
});

describe("approvalBlock", () => {
  const offer = { id: "q", status: "sent", supersededAt: null, validUntil: "2027-02-01" };
  const review = { quotationId: "q" };

  it("lets a valid offer, or a version without one, be approved", () => {
    expect(approvalBlock(review, offer, "2027-01-02")).toBeNull();
    expect(approvalBlock({ quotationId: null }, null, "2027-01-02")).toBeNull();
    expect(approvalBlock(review, { ...offer, status: "accepted", validUntil: "2026-01-01" }, "2027-01-02")).toBeNull();
  });

  it("names why it cannot", () => {
    expect(approvalBlock(review, { ...offer, validUntil: "2027-01-01" }, "2027-01-02")).toBe("expired");
    expect(approvalBlock(review, { ...offer, status: "cancelled" }, "2027-01-02")).toBe("changed");
    expect(approvalBlock(review, { ...offer, status: "rejected" }, "2027-01-02")).toBe("rejected");
    expect(approvalBlock(review, { ...offer, supersededAt: "2027-01-01" }, "2027-01-02")).toBe("changed");
    expect(approvalBlock(review, null, "2027-01-02")).toBe("changed");
  });
});

describe("the client's order", () => {
  const facts: OrderFacts = { stage: null, approvedAt: "2026-12-18T10:00:00Z", materialsAt: null, productionAt: null, controlAt: null, installStart: "2027-01-14T07:00:00Z", installEnd: "2027-01-14T15:00:00Z" };

  it("follows the order's stage and keeps the planned installation date", () => {
    expect(orderProgress(facts)).toMatchObject({ stage: "preparing", percent: 5 });
    // Without an order nothing is being worked on yet.
    expect(orderProgress(facts).steps.map((s) => s.state)).toEqual(["done", "later", "later", "later", "later"]);
    const cutting = orderProgress({ ...facts, stage: "cutting", materialsAt: "2026-12-21T08:00:00Z", productionAt: "2026-12-28T08:00:00Z" });
    expect(cutting.steps.map((s) => s.state)).toEqual(["done", "done", "current", "later", "later"]);
    expect(cutting.steps[4].at).toBe(facts.installStart);
    expect(cutting.steps[3].at).toBeNull();
    expect(orderProgress({ ...facts, stage: "completed" }).steps.every((s) => s.state === "done")).toBe(true);
  });

  it("writes a calendar file", () => {
    const file = calendarFile({ uid: "x", title: "Montimi, kuzhina", start: facts.installStart!, end: facts.installEnd!, now: new Date("2027-01-02T00:00:00Z") });
    expect(file).toContain("DTSTART:20270114T070000Z\r\nDTEND:20270114T150000Z");
    expect(file).toContain("SUMMARY:Montimi\\, kuzhina");
  });
});

describe("a version approved without an offer", () => {
  it("keeps the project at the offer until one is accepted", () => {
    const input = { status: "approved", roomCount: 1, latestReviewStatus: "approved", productionStatus: null, priceMissing: true };
    expect(deriveJourney({ ...input, quotationStatuses: [] }).current).toBe(2);
    expect(deriveJourney({ ...input, quotationStatuses: ["sent"] }).current).toBe(3);
    expect(deriveJourney({ ...input, priceMissing: false, quotationStatuses: ["accepted"] }).current).toBe(4);
    expect(deriveJourney({ ...input, quotationStatuses: [], productionStatus: "cutting" }).current).toBe(4);
  });

  it("asks for the offer, not the order, on Ballina", () => {
    const empty: TodoInput = { designChanged: [], approvedWithoutOrder: [], quotationsReady: [], openRequests: [], measurementsSoon: [], expiringQuotations: [] };
    const row = { projectId: "p", projectName: "Kuzhina", decidedAt: "2027-01-01" };
    expect(buildTodoItems({ ...empty, approvedWithoutOrder: [{ ...row, needsOffer: true }] })[0].action).toBe("Përgatit ofertën");
    expect(buildTodoItems({ ...empty, approvedWithoutOrder: [row] })[0].action).toBe("Krijo porosinë e prodhimit");
  });
});
