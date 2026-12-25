"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { moneySq } from "@/features/quotations/labels";
import { formatDateSq } from "@/lib/format/date-sq";

import { savePayment } from "../actions/preproduction-actions";
import { PREPRODUCTION_LABELS as L } from "../labels";
import { PAYMENT_METHODS, paymentPlan, type PaymentMethod, type PaymentPlan, type PaymentRow } from "../preproduction";

const FIELD = "h-11 w-full rounded-[10px] border border-input bg-card px-3 text-[15px]";

export function PaymentsCard({ projectId, plan, stored, version, canEdit }: { projectId: string; plan: PaymentPlan; stored: PaymentRow[]; version: number | null; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<PaymentRow>();
  const [error, setError] = useState<string>();
  const money = (v: string | null) => moneySq(v, "EUR");

  const edit = (row: PaymentRow) => {
    setError(undefined);
    // Only a stored amount is edited: an empty one keeps following the total.
    setDraft({ ...row, amount: stored.find((r) => r.kind === row.kind)?.amount ?? null });
  };
  const set = (patch: Partial<PaymentRow>) => setDraft((d) => d && { ...d, ...patch });
  // What an empty amount stands for, with the percentage being typed.
  const computed =
    draft && /^\d{1,3}(\.\d{1,2})?$/.test(draft.percent.trim())
      ? (paymentPlan(plan.total, [...stored.filter((r) => r.kind !== draft.kind), { ...draft, percent: draft.percent.trim(), amount: null }]).rows.find((r) => r.kind === draft.kind)?.amount ?? null)
      : null;
  const save = () =>
    startTransition(async () => {
      if (!draft) return;
      setError(undefined);
      // A paid instalment stores its amount, so it never changes afterwards.
      const amount = draft.amount?.trim() || (draft.paidDate ? computed : null);
      const result = await savePayment(projectId, { ...draft, amount, method: draft.paidDate ? (draft.method ?? "cash") : null });
      if (!result.ok) return setError(result.error);
      setDraft(undefined);
      router.refresh();
    });

  return (
    <section aria-labelledby="payments" className="rounded-[14px] border bg-card p-5">
      <h2 id="payments" className="mb-2 text-base font-semibold">
        {L.payments}
      </h2>
      <dl className="text-sm tabular-nums">
        <div className="flex justify-between border-b border-line-soft py-2.5">
          <dt>{L.total(version)}</dt>
          <dd className="font-semibold">{money(plan.total)}</dd>
        </div>
        {plan.rows.map((row) => (
          <div key={row.kind} className="border-b border-line-soft py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt>
                {L.kinds[row.kind]} {row.percent}%
              </dt>
              <dd className={row.paidDate ? "font-semibold text-primary" : "font-semibold"}>{row.paidDate ? L.paid : money(row.amount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
              <span>{row.paidDate ? `${money(row.amount)} · ${L.paidOn(formatDateSq(row.paidDate), L.methods[row.method ?? "other"])}` : row.dueDate ? L.due(formatDateSq(row.dueDate)) : ""}</span>
              {canEdit && draft?.kind !== row.kind && (
                <button type="button" className="min-h-11 text-primary hover:underline" onClick={() => edit(row)}>
                  {L.edit}
                </button>
              )}
            </div>
            {draft?.kind === row.kind && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Field id="percent" label={L.percent}>
                  <Input id="percent" className={FIELD} inputMode="decimal" value={draft.percent} onChange={(e) => set({ percent: e.target.value })} />
                </Field>
                <Field id="amount" label={L.amount}>
                  <Input id="amount" className={FIELD} inputMode="decimal" placeholder={computed ?? undefined} value={draft.amount ?? ""} onChange={(e) => set({ amount: e.target.value })} />
                </Field>
                <Field id="due" label={L.dueDate}>
                  <Input id="due" type="date" className={FIELD} value={draft.dueDate ?? ""} onChange={(e) => set({ dueDate: e.target.value || null })} />
                </Field>
                <Field id="paid" label={L.paidDate}>
                  <Input id="paid" type="date" className={FIELD} value={draft.paidDate ?? ""} onChange={(e) => set({ paidDate: e.target.value || null })} />
                </Field>
                <Field id="method" label={L.method}>
                  <select id="method" className={FIELD} value={draft.method ?? "cash"} onChange={(e) => set({ method: e.target.value as PaymentMethod })}>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {L.methods[m]}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="flex items-end gap-2">
                  <Button className="h-11 rounded-xl" disabled={pending} onClick={save}>
                    {pending && <Loader2 className="animate-spin" aria-hidden />}
                    {L.save}
                  </Button>
                  <Button variant="ghost" className="h-11" disabled={pending} onClick={() => setDraft(undefined)}>
                    {L.cancel}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
        <div className="flex justify-between pt-2.5">
          <dt>{L.remaining}</dt>
          <dd className="font-semibold">{money(plan.remaining)}</dd>
        </div>
      </dl>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </Label>
      {children}
    </div>
  );
}
