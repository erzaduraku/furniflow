import { describe, expect, it } from "vitest";

import { canStartProduction, CHECK_ITEMS, MANUAL_CHECK_ITEMS, paymentPlan, type CheckRow, type PaymentRow } from "@/features/production/preproduction";

const paid = (amount: string): PaymentRow => ({ kind: "deposit", percent: "30", amount, dueDate: null, paidDate: "2026-12-20", method: "cash" });
const done: CheckRow[] = MANUAL_CHECK_ITEMS.map((item) => ({ item, doneAt: "2026-12-20T10:00:00Z" }));
const approved = { state: "approved" as const, decidedAt: "2026-12-18T10:00:00Z" };

describe("paymentPlan", () => {
  it("splits 30/60/10 with the rounding on the last instalment", () => {
    const plan = paymentPlan("1000.01", []);
    expect(plan.rows.map((r) => r.amount)).toEqual(["300.00", "600.01", "100.00"]);
    expect(plan.remaining).toBe("1000.01");
  });

  it("keeps a paid amount and moves a total change to the open instalments", () => {
    const plan = paymentPlan("1200.00", [paid("300.00")]);
    expect(plan.rows.map((r) => r.amount)).toEqual(["300.00", "720.00", "180.00"]);
    expect(plan).toMatchObject({ paid: "300.00", remaining: "900.00" });
  });

  it("has no amounts without a total", () => {
    const plan = paymentPlan(null, []);
    expect(plan.rows.every((r) => r.amount === null)).toBe(true);
    expect(plan.remaining).toBeNull();
  });
});

describe("canStartProduction", () => {
  it("needs every item", () => {
    expect(canStartProduction(done, [paid("300")], approved)).toMatchObject({ ok: true, missing: [], done: CHECK_ITEMS.length });
    expect(canStartProduction([], [], { state: "none", decidedAt: null })).toMatchObject({ ok: false, missing: [...CHECK_ITEMS], done: 0 });
  });

  it("lets an override pass missing items but never a pending change", () => {
    const override: CheckRow[] = [{ item: "override", doneAt: "2026-12-19T10:00:00Z" }];
    expect(canStartProduction(override, [], approved)).toMatchObject({ ok: true, overridden: true });
    expect(canStartProduction(override, [], { state: "pending", decidedAt: null })).toMatchObject({ ok: false, pendingChange: true });
  });

  it("ignores an override written before the current approval", () => {
    const stale: CheckRow[] = [{ item: "override", doneAt: "2026-12-17T10:00:00Z" }];
    expect(canStartProduction(stale, [], approved)).toMatchObject({ ok: false, overridden: false });
  });
});
