"use client";

import { AlertTriangle, ChevronRight, Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { changeQuotationStatus, previewGeneratedLines, saveQuotationDraft, setQuotationShared } from "../actions/quotation-actions";
import { OFFER_LABELS as L } from "../labels";
import { isGeneratedItem } from "../payload";
import { calculateTotals, customerUnitPrice, type PricingConfig, type PricingIssue } from "../pricing/engine";
import type { QuotationItemInput } from "../schemas";
import type { DiscountType } from "../status";
import { CARD, validNumber } from "./quotation-editor-shared";
import { QuotationLineGroups } from "./quotation-lines";
import { QuotationPartsTable } from "./quotation-parts-table";
import { QuotationPricingForms } from "./quotation-pricing-forms";
import { QuotationTotalsCard } from "./quotation-totals-card";

type Props = {
  quotationId: string;
  updatedAt: string;
  currency: string;
  snapshotId: string | null;
  initial: {
    items: QuotationItemInput[];
    discountType: DiscountType;
    discountValue: string;
    taxRate: string | null;
    validUntil: string | null;
    notes: string | null;
    terms: string | null;
    internalNotes: string | null;
    pricing: PricingConfig;
  };
};

const FOOT_LINK = "inline-flex min-h-11 items-center gap-1 text-sm text-primary hover:underline disabled:opacity-50";
const DAY = 86_400_000;

/** Draft quotation editor (admins). Totals shown here are a preview; the server recalculates them on save. */
export function QuotationEditor({ quotationId, updatedAt: initialUpdatedAt, currency, snapshotId: initialSnapshot, initial }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [snapshotId, setSnapshotId] = useState(initialSnapshot);
  const [items, setItems] = useState(initial.items);
  const [discountType, setDiscountType] = useState<DiscountType>(initial.discountType);
  const [discountValue, setDiscountValue] = useState(initial.discountValue);
  const [taxRate, setTaxRate] = useState(initial.taxRate ?? "");
  const [validUntil, setValidUntil] = useState(initial.validUntil ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [terms, setTerms] = useState(initial.terms ?? "");
  const [internalNotes, setInternalNotes] = useState(initial.internalNotes ?? "");
  const [pricing, setPricing] = useState(initial.pricing);
  const [issues, setIssues] = useState<PricingIssue[]>([]);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string }>();
  const [dirty, setDirty] = useState(false);
  const [showParts, setShowParts] = useState(false);
  const [sending, setSending] = useState(false);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => setDirty(true);
  const updateItem = (id: string, patch: Partial<QuotationItemInput>) => {
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    touch();
  };

  const invalidItems = items.filter((i) => !validNumber(i.quantity) || (i.unitPrice !== null && !validNumber(i.unitPrice)) || !i.description.trim());
  const totals = useMemo(() => {
    if (invalidItems.length || !validNumber(discountValue) || (taxRate && !validNumber(taxRate))) return null;
    return calculateTotals({ items, discountType, discountValue, taxRate: taxRate || null });
  }, [items, discountType, discountValue, taxRate, invalidItems.length]);

  const draftInput = () => ({ items, discountType, discountValue: discountType === "none" ? "0" : discountValue, taxRate, validUntil: validUntil || null, notes, terms, internalNotes, pricing });

  const recalc = () => {
    setMessage(undefined);
    startTransition(async () => {
      const result = await previewGeneratedLines(quotationId, pricing);
      if (!result.ok) return setMessage({ kind: "error", text: result.error });
      setItems((list) => [...result.items, ...list.filter((i) => !isGeneratedItem(i))]);
      setSnapshotId(result.snapshotId);
      setIssues(result.issues);
      touch();
      setMessage({ kind: "ok", text: L.recalculated });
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

  const addManual = () => {
    setItems((list) => [
      ...list,
      { id: crypto.randomUUID(), description: "", category: "other", quantity: "1", unit: "pcs", unitPrice: null, unitCost: null, sourceReference: null, costSource: { kind: "manual" } },
    ]);
    setShowParts(true);
    touch();
  };

  const setPricingField = <K extends keyof PricingConfig>(key: K, value: PricingConfig[K]) => {
    setPricing((p) => ({ ...p, [key]: value }));
    touch();
  };

  /** The profit slider re-prices every line that came from the design, the same way the server does on recalculation. */
  const setMargin = (pct: string) => {
    setPricing((p) => ({ ...p, marginPct: pct }));
    setItems((list) => list.map((i) => (isGeneratedItem(i) && validNumber(i.unitCost) ? { ...i, unitPrice: customerUnitPrice(i.unitCost as string, pct) } : i)));
    touch();
  };

  const marginValue = validNumber(pricing.marginPct) ? Math.round(Number(pricing.marginPct)) : 0;
  const validDays = validUntil ? Math.round((new Date(`${validUntil}T00:00:00Z`).getTime() - now) / DAY) : null;
  const canSend = !pending && totals !== null && totals.missingPrices === 0 && totals.errors.length === 0 && items.length > 0;
  const pdfBlocked = totals === null || totals.missingPrices > 0 ? L.pdfNeedsPrices : dirty ? L.pdfNeedsSave : null;

  return (
    <div className="space-y-[22px]">
      <div className="flex flex-col gap-[22px] lg:flex-row lg:items-start">
        <section aria-labelledby="offer-lines" className={cn(CARD, "min-w-0 flex-[1_1_560px] px-5 pt-2 pb-4")}>
          <h2 id="offer-lines" className="sr-only">
            {L.lines}
          </h2>
          {issues.length > 0 && (
            <Alert className="mt-3">
              <AlertTriangle aria-hidden />
              <AlertDescription>
                <ul className="list-disc pl-4">
                  {issues.map((issue, i) => (
                    <li key={i}>{issue.message}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          <QuotationLineGroups items={items} currency={currency} />
          <div className="mt-2 flex flex-wrap items-center gap-x-5 border-t border-line-soft pt-2">
            <button type="button" className={cn(FOOT_LINK, "font-semibold")} onClick={addManual} disabled={pending}>
              {L.addLine}
            </button>
            <button type="button" className={FOOT_LINK} aria-expanded={showParts} aria-controls="offer-parts" onClick={() => setShowParts((v) => !v)}>
              {showParts ? L.hideParts : L.showParts} <ChevronRight className={cn("size-4 transition-transform", showParts && "rotate-90")} aria-hidden />
            </button>
            <button type="button" className={FOOT_LINK} onClick={recalc} disabled={pending}>
              {L.recalc}
            </button>
          </div>
        </section>

        <QuotationTotalsCard
          {...{ quotationId, currency, totals, marginValue, setMargin, discountType, setDiscountType, discountValue, setDiscountValue, taxRate, setTaxRate, touch, validUntil, validDays, canSend, setSending, pdfBlocked }}
        />
      </div>

      {showParts && (
        <div id="offer-parts" className="space-y-[22px]">
          <QuotationPartsTable {...{ items, setItems, updateItem, totals, currency, pending, addManual, touch }} />
          <QuotationPricingForms
            {...{ currency, pricing, setPricingField, discountType, setDiscountType, validUntil, setValidUntil, notes, setNotes, terms, setTerms, internalNotes, setInternalNotes, touch }}
          />
        </div>
      )}

      {(dirty || message) && (
        <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-background/95 py-3 backdrop-blur">
          {message && (
            <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
              {message.text}
            </p>
          )}
          {dirty && !message && <p className="text-sm text-muted-foreground">{L.unsaved}</p>}
          <Button className="h-11 rounded-xl" onClick={save} disabled={pending || !dirty || invalidItems.length > 0}>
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
