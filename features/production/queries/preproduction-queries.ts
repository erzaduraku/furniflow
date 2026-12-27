import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { personName } from "@/features/projects/format";
import type { Database } from "@/types/database";

import { canStartProduction, type ApprovalState, type CheckRow, type ManualCheckItem, type PaymentKind, type PaymentMethod, type PaymentRow } from "../preproduction";
import { isMissingSchema } from "./preproduction-db";

type Client = SupabaseClient<Database>;

const text = (v: number | string | null) => (v === null ? null : String(v));

export type ApprovalInfo = ApprovalState & {
  /** Newest review that was not withdrawn (null = the design was never published). */
  latestNumber: number | null;
  approvedReviewId: string | null;
  approvedNumber: number | null;
  approvedQuotationId: string | null;
  /** True when the client decided in the portal, false when staff recorded it. */
  byClient: boolean;
};

export async function getApprovalInfo(supabase: Client, projectId: string): Promise<ApprovalInfo> {
  const [state, reviews] = await Promise.all([
    supabase.rpc("project_design_state", { p_project_id: projectId }),
    supabase.from("design_reviews").select("id, review_number, status, decided_at, quotation_id").eq("project_id", projectId).neq("status", "superseded").order("review_number", { ascending: false }),
  ]);
  if (state.error || reviews.error) throw new Error("Failed to load the design approval", { cause: state.error ?? reviews.error });
  const current = state.data?.[0];
  const latest = reviews.data[0] ?? null;
  const approved = reviews.data.find((r) => r.status === "approved") ?? null;
  const { data: decision } = approved
    ? await supabase.from("design_approvals").select("client_id, recorded_by").eq("design_review_id", approved.id).eq("decision", "approved").limit(1).maybeSingle()
    : { data: null };
  return {
    state: !latest ? "none" : current?.approval_current ? "approved" : "pending",
    decidedAt: approved?.decided_at ?? null,
    latestNumber: latest?.review_number ?? null,
    approvedReviewId: approved?.id ?? null,
    approvedNumber: approved?.review_number ?? null,
    approvedQuotationId: approved?.quotation_id ?? null,
    byClient: !!decision && decision.client_id === decision.recorded_by,
  };
}

/** Why the project cannot get a production order yet; null when it can. The database refuses the same cases. */
export type OrderBlock = "changePending" | "notReady" | null;

export async function loadOrderBlock(supabase: Client, projectId: string): Promise<OrderBlock> {
  const [checks, deposit, approval] = await Promise.all([
    supabase.from("preproduction_checks").select("item, done_at").eq("project_id", projectId),
    supabase.rpc("project_deposit_paid_on", { p_project_id: projectId }),
    getApprovalInfo(supabase, projectId),
  ]);
  if (isMissingSchema(checks.error?.code)) return null;
  if (checks.error || deposit.error) throw new Error("Failed to load the pre-production check", { cause: checks.error ?? deposit.error });
  const start = canStartProduction(
    checks.data.map((c) => ({ item: c.item as CheckRow["item"], doneAt: c.done_at })),
    [{ kind: "deposit", paidDate: deposit.data ?? null }],
    approval,
  );
  return start.pendingChange ? "changePending" : start.ok ? null : "notReady";
}

export type CheckState = CheckRow & { doneBy: string | null; note: string | null; requestedAt: string | null };

export type Preproduction = {
  /** False until the pre-production migration is applied. */
  available: boolean;
  checks: CheckState[];
  /** Amounts and dates; admins only, so empty for other staff. */
  payments: PaymentRow[];
  /** Known to all staff, without the amount. */
  depositPaidOn: string | null;
  approval: ApprovalInfo;
  /** Total the client pays (admins only: quotations are not visible to others). */
  total: string | null;
};

export async function loadPreproduction(supabase: Client, projectId: string): Promise<Preproduction> {
  const [checks, payments, deposit, approval, quotations] = await Promise.all([
    supabase.from("preproduction_checks").select("item, done_at, done_by, note, requested_at").eq("project_id", projectId),
    supabase.from("project_payments").select("kind, percent, amount, due_date, paid_date, method").eq("project_id", projectId),
    supabase.rpc("project_deposit_paid_on", { p_project_id: projectId }),
    getApprovalInfo(supabase, projectId),
    supabase.from("quotations").select("id, total_amount, status").eq("project_id", projectId).is("superseded_at", null).is("archived_at", null).in("status", ["accepted", "sent", "viewed"]).order("created_at", { ascending: false }),
  ]);
  const missing = isMissingSchema(checks.error?.code) || isMissingSchema(payments.error?.code);
  if (!missing && (checks.error || payments.error)) throw new Error("Failed to load the pre-production check", { cause: checks.error ?? payments.error });

  const doneBy = (checks.data ?? []).flatMap((c) => (c.done_by ? [c.done_by] : []));
  const { data: people } = doneBy.length ? await supabase.from("profiles").select("id, full_name, email").in("id", doneBy) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, personName(p)]));
  const quotation = quotations.data?.find((q) => q.status === "accepted") ?? quotations.data?.[0];

  return {
    available: !missing,
    checks: (checks.data ?? []).map((c) => ({ item: c.item as ManualCheckItem | "override", doneAt: c.done_at, doneBy: c.done_by ? (names.get(c.done_by) ?? null) : null, note: c.note, requestedAt: c.requested_at })),
    payments: (payments.data ?? []).map((p) => ({ kind: p.kind as PaymentKind, percent: String(p.percent), amount: text(p.amount), dueDate: p.due_date, paidDate: p.paid_date, method: p.method as PaymentMethod | null })),
    depositPaidOn: deposit.data ?? null,
    approval,
    total: quotation ? String(quotation.total_amount) : null,
  };
}
