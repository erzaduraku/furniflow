import { add, compare, dec, percentOf, round2, sub, toFixed, ZERO } from "@/lib/money/decimal";

/*
 * Pre-production check and payment plan. Pure: no database, no React.
 * The database repeats the gate (`private.production_start_gate`); keep both in step.
 */

export const MANUAL_CHECK_ITEMS = ["measured", "appliances", "installer_plan", "materials"] as const;
export type ManualCheckItem = (typeof MANUAL_CHECK_ITEMS)[number];
/** Order of the checklist on screen. */
export const CHECK_ITEMS = ["approval", "deposit", ...MANUAL_CHECK_ITEMS] as const;
export type CheckItem = (typeof CHECK_ITEMS)[number];

export const PAYMENT_KINDS = ["deposit", "before_installation", "after_delivery"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];
export const PAYMENT_METHODS = ["cash", "bank", "card", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const DEFAULT_PERCENT: Record<PaymentKind, string> = { deposit: "30", before_installation: "60", after_delivery: "10" };

export type PaymentRow = {
  kind: PaymentKind;
  percent: string;
  amount: string | null;
  dueDate: string | null;
  paidDate: string | null;
  method: PaymentMethod | null;
};

export type PaymentPlan = { rows: PaymentRow[]; total: string | null; paid: string; remaining: string | null };

/**
 * The three instalments. A stored amount wins (a paid instalment never changes); the others follow the current total.
 * When the percentages add up to 100, the last open instalment absorbs the rounding so the plan sums to the total.
 */
export function paymentPlan(total: string | null, stored: readonly PaymentRow[]): PaymentPlan {
  const rows = PAYMENT_KINDS.map(
    (kind) => stored.find((r) => r.kind === kind) ?? { kind, percent: DEFAULT_PERCENT[kind], amount: null, dueDate: null, paidDate: null, method: null },
  );
  const wholePlan = compare(add(...rows.map((r) => dec(r.percent))), dec("100")) === 0;
  const lastOpen = wholePlan ? rows.findLastIndex((r) => r.amount === null) : -1;
  let allocated = ZERO;
  const priced = rows.map((row, index) => {
    let amount = row.amount;
    if (amount === null && total !== null && index !== lastOpen) amount = toFixed(round2(percentOf(dec(total), dec(row.percent))), 2);
    if (amount !== null) allocated = add(allocated, dec(amount));
    return { ...row, amount };
  });
  if (total !== null && lastOpen >= 0) {
    const rest = sub(dec(total), allocated);
    priced[lastOpen].amount = toFixed(compare(rest, ZERO) > 0 ? rest : ZERO, 2);
  }
  const paid = add(...priced.map((r) => (r.paidDate && r.amount !== null ? dec(r.amount) : ZERO)));
  return { rows: priced, total, paid: toFixed(paid, 2), remaining: total === null ? null : toFixed(sub(dec(total), paid), 2) };
}

export type CheckRow = { item: ManualCheckItem | "override"; doneAt: string | null };

/** `pending`: a published design change is waiting for approval, or the design changed after it. */
export type ApprovalState = { state: "approved" | "pending" | "none"; decidedAt: string | null };

export type StartCheck = {
  ok: boolean;
  /** Required items that are not done (also listed when an override allows the start). */
  missing: CheckItem[];
  pendingChange: boolean;
  overridden: boolean;
  done: number;
};

export function canStartProduction(checks: readonly CheckRow[], payments: readonly Pick<PaymentRow, "kind" | "paidDate">[], approval: ApprovalState): StartCheck {
  const done = (item: CheckItem) => {
    if (item === "approval") return approval.state === "approved";
    if (item === "deposit") return payments.some((p) => p.kind === "deposit" && p.paidDate !== null);
    return checks.some((c) => c.item === item && c.doneAt !== null);
  };
  const missing = CHECK_ITEMS.filter((item) => !done(item));
  const pendingChange = approval.state === "pending";
  // An override only counts for the approval it was written after.
  const overridden = checks.some(
    (c) => c.item === "override" && c.doneAt !== null && (approval.state !== "approved" || approval.decidedAt === null || Date.parse(c.doneAt) >= Date.parse(approval.decidedAt)),
  );
  return { ok: !pendingChange && (missing.length === 0 || overridden), missing, pendingChange, overridden, done: CHECK_ITEMS.length - missing.length };
}
