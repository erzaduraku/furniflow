"use client";

import { Loader2, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { changeQuotationStatus, previewIncludedLines, saveQuotationDraft, setQuotationShared } from "../actions/quotation-actions";
import { MANUAL_LABELS as M, moneySq, OFFER_LABELS as L } from "../labels";
import { extraItem, hasManualTotal, isExtraItem, isIncludedItem, isTotalItem, totalItem } from "../manual";
import { calculateTotals, type PricingConfig } from "../pricing/engine";
import type { QuotationItemInput } from "../schemas";
import { DISCOUNT_TYPES, type DiscountType } from "../status";
import { CARD, FIELD, validNumber } from "./quotation-editor-shared";

type Props = {
  quotationId: string;
  updatedAt: string;
  currency: string;
  snapshotId: string | null;
  initial: {
    items: QuotationItemInput[];
    discountType: DiscountType;
    discountValue: string;
    validUntil: string | null;
    notes: string | null;
    terms: string | null;
    internalNotes: string | null;
    pricing: PricingConfig;
  };
};

type Extra = { id: string; description: string; amount: string };

const SELECT = "h-[46px] w-full rounded-[10px] border border-input bg-card px-3 text-[15px]";

/** Draft quotation with a typed price (admins). The included lines come from the design and carry no price. */
export function ManualQuotationEditor({ quotationId, updatedAt: initialUpdatedAt, currency, snapshotId: initialSnapshot, initial }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [snapshotId, setSnapshotId] = useState(initialSnapshot);
  const [totalId] = useState(() => initial.items.find(isTotalItem)?.id ?? crypto.randomUUID());
  const [price, setPrice] = useState(initial.items.find(isTotalItem)?.unitPrice ?? "");
  const [extras, setExtras] = useState<Extra[]>(() => initial.items.filter(isExtraItem).map((i) => ({ id: i.id, description: i.description, amount: i.unitPrice ?? "" })));
  const [included, setIncluded] = useState(() => initial.items.filter(isIncludedItem));
  const [discountType, setDiscountType] = useState<DiscountType>(initial.discountType);
  const [discountValue, setDiscountValue] = useState(initial.discountValue);
  const [validUntil, setValidUntil] = useState(initial.validUntil ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [terms, setTerms] = useState(initial.terms ?? "");
  const [internalNotes, setInternalNotes] = useState(initial.internalNotes ?? "");
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string }>();
  const [dirty, setDirty] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => setDirty(true);
  const priceOk = price.trim() === "" || validNumber(price);
  const discountOk = discountType === "none" || validNumber(discountValue);
  const extrasOk = extras.every((x) => x.description.trim() && validNumber(x.amount));
  const items = [totalItem(price.trim() || null, totalId), ...extras.map((x) => extraItem(x.description, x.amount.trim() || null, x.id)), ...included];
  const hasPrice = priceOk && hasManualTotal(items);
  const totals = hasPrice && discountOk && extrasOk ? calculateTotals({ items, discountType, discountValue: discountType === "none" ? "0" : discountValue, taxRate: null }) : null;
  const saveable = priceOk && discountOk && extrasOk;

  const draftInput = () => ({ items, discountType, discountValue: discountType === "none" ? "0" : discountValue, taxRate: null, validUntil: validUntil || null, notes, terms, internalNotes, pricing: initial.pricing });

  const refresh = () => {
    setMessage(undefined);
    startTransition(async () => {
      const result = await previewIncludedLines(quotationId);
      if (!result.ok) return setMessage({ kind: "error", text: result.error });
      setIncluded(result.items);
      setSnapshotId(result.snapshotId);
      touch();
      setMessage({ kind: "ok", text: M.refreshed });
    });
  };

  const save = () => {
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveQuotationDraft(quotationId, updatedAt, draftInput(), snapshotId);
      if (!result.ok) return setMessage({ kind: "error", text: result.error });
      setUpdatedAt(result.updatedAt);
      setDirty(false);
      setMessage({ kind: "ok", text: L.saved });
      router.refresh();
    });
  };

  const send = () => {
    setMessage(undefined);
    startTransition(async () => {
      let stamp = updatedAt;
      if (dirty) {
        const saved = await saveQuotationDraft(quotationId, updatedAt, draftInput(), snapshotId);
        if (!saved.ok) return (setSending(false), setMessage({ kind: "error", text: saved.error }));
        stamp = saved.updatedAt;
        setUpdatedAt(stamp);
        setDirty(false);
      }
      const sent = await changeQuotationStatus(quotationId, stamp, "sent");
      if (!sent.ok) return (setSending(false), setMessage({ kind: "error", text: sent.error }));
      const shared = await setQuotationShared(quotationId, true);
      setSending(false);
      if (!shared.ok) setMessage({ kind: "error", text: shared.error });
      router.refresh();
    });
  };

  const setExtra = (id: string, patch: Partial<Extra>) => {
    setExtras((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    touch();
  };
  const field = (id: string, label: string, control: React.ReactNode) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </Label>
      {control}
    </div>
  );

  return (
    <div className="space-y-[22px]">
      <div className="flex flex-col gap-[22px] lg:flex-row lg:items-start">
        <div className="min-w-0 flex-[1_1_560px] space-y-[22px]">
          <section aria-labelledby="included" className={cn(CARD, "p-5")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="included" className="text-base font-semibold">
                {M.included}
              </h2>
              <Button variant="ghost" className="h-11 text-primary" onClick={refresh} disabled={pending}>
                {M.refresh}
              </Button>
            </div>
            {included.length === 0 ? (
              <p className="py-3 text-[15px] text-muted-foreground">{M.noIncluded}</p>
            ) : (
              <ul className="text-[15px]">
                {included.map((i) => (
                  <li key={i.id} className="border-b border-line-soft py-2.5 last:border-b-0">
                    {i.description}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="extras" className={cn(CARD, "space-y-2 p-5")}>
            <h2 id="extras" className="text-base font-semibold">
              {M.extras}
            </h2>
            {extras.map((x) => (
              <div key={x.id} className="flex gap-2">
                <Input aria-label={M.extraText} placeholder={M.extraText} maxLength={500} className={FIELD} value={x.description} onChange={(e) => setExtra(x.id, { description: e.target.value })} />
                <Input aria-label={M.extraAmount} placeholder={M.extraAmount} inputMode="decimal" className={cn(FIELD, "w-32 text-right")} value={x.amount} onChange={(e) => setExtra(x.id, { amount: e.target.value })} />
                <Button variant="ghost" className="size-11 shrink-0" aria-label={M.removeExtra} onClick={() => (setExtras((list) => list.filter((e) => e.id !== x.id)), touch())}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            {!extrasOk && <p className="text-[13px] text-attention-foreground">{M.extraIncomplete}</p>}
            <button type="button" className="min-h-11 text-sm font-semibold text-primary hover:underline" onClick={() => (setExtras((list) => [...list, { id: crypto.randomUUID(), description: "", amount: "" }]), touch())}>
              {M.addExtra}
            </button>
          </section>

          <section aria-labelledby="offer-terms" className={cn(CARD, "space-y-4 p-5")}>
            <h2 id="offer-terms" className="text-base font-semibold">
              {L.termsTitle}
            </h2>
            {field("notes", L.notes, <Textarea id="notes" maxLength={5000} value={notes} onChange={(e) => (setNotes(e.target.value), touch())} />)}
            {field("terms", L.terms, <Textarea id="terms" maxLength={10000} rows={5} value={terms} onChange={(e) => (setTerms(e.target.value), touch())} />)}
            {field("internal-notes", L.internalNotes, <Textarea id="internal-notes" maxLength={5000} value={internalNotes} onChange={(e) => (setInternalNotes(e.target.value), touch())} />)}
          </section>
        </div>

        <section aria-labelledby="offer-total" className={cn(CARD, "flex flex-[1_1_320px] flex-col gap-3.5 p-5 lg:max-w-[380px]")}>
          <h2 id="offer-total" className="text-base font-semibold">
            {L.total}
          </h2>
          {field("manual-total", M.total, <Input id="manual-total" required aria-required aria-invalid={!priceOk} inputMode="decimal" className={cn(FIELD, "text-right text-lg font-semibold")} value={price} onChange={(e) => (setPrice(e.target.value), touch())} />)}
          <div className="grid grid-cols-2 gap-3">
            {field(
              "discount-type",
              L.discountType,
              <select id="discount-type" className={SELECT} value={discountType} onChange={(e) => (setDiscountType(e.target.value as DiscountType), touch())}>
                {DISCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t === "none" ? L.discountNone : t === "percent" ? L.discountPercent : L.discountAmount(currency)}
                  </option>
                ))}
              </select>,
            )}
            {discountType !== "none" &&
              field("discount", L.discount, <Input id="discount" aria-invalid={!discountOk} inputMode="decimal" className={cn(FIELD, "text-right")} value={discountValue} onChange={(e) => (setDiscountValue(e.target.value), touch())} />)}
          </div>
          {field("valid-until", L.validUntilField, <Input id="valid-until" type="date" className={FIELD} value={validUntil} onChange={(e) => (setValidUntil(e.target.value), touch())} />)}
          <div className="border-t pt-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold">{L.clientTotal}</span>
              <span className="text-[26px] font-bold tabular-nums" aria-live="polite">
                {totals ? moneySq(totals.total, currency) : "—"}
              </span>
            </div>
            {!hasPrice && <p className="mt-1 text-[13px] text-attention-foreground">{M.totalRequired}</p>}
            {totals?.errors.map((e) => (
              <p key={e} className="mt-1 text-[13px] text-destructive">
                {e}
              </p>
            ))}
          </div>
          <Button className="h-[52px] rounded-xl text-base" disabled={pending || !totals || totals.errors.length > 0} onClick={() => setSending(true)}>
            {L.send}
          </Button>
          {totals && !dirty ? (
            <a href={`/quotations/${quotationId}/pdf`} className="inline-flex h-[46px] items-center justify-center rounded-xl border border-input bg-card text-[15px] font-medium hover:bg-muted">
              {L.downloadPdf}
            </a>
          ) : (
            <Button variant="outline" className="h-[46px] rounded-xl bg-card text-[15px]" disabled title={totals ? L.pdfNeedsSave : M.totalRequired}>
              {L.downloadPdf}
            </Button>
          )}
        </section>
      </div>

      {(dirty || message) && (
        <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-background/95 py-3 backdrop-blur">
          <p role={message?.kind === "error" ? "alert" : "status"} className={message?.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {message?.text ?? L.unsaved}
          </p>
          <Button className="h-11 rounded-xl" onClick={save} disabled={pending || !dirty || !saveable}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {L.save}
          </Button>
        </div>
      )}

      <AlertDialog open={sending} onOpenChange={(open) => !pending && setSending(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{L.sendTitle}</AlertDialogTitle>
            <AlertDialogDescription>{L.sendBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{L.cancel}</AlertDialogCancel>
            <Button disabled={pending} onClick={send}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {L.sendConfirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
