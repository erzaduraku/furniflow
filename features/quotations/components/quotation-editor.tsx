"use client";

import { AlertTriangle, ChevronRight, Loader2, Plus, Save, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateSq } from "@/lib/format/date-sq";
import { compare, dec, div, isDecimalText, mul, sub, toFixed, ZERO } from "@/lib/money/decimal";
import { cn } from "@/lib/utils";

import { changeQuotationStatus, previewGeneratedLines, saveQuotationDraft, setQuotationShared } from "../actions/quotation-actions";
import { moneySq, OFFER_LABELS as L } from "../labels";
import { isGeneratedItem } from "../payload";
import { calculateTotals, customerUnitPrice, type PricingConfig, type PricingIssue } from "../pricing/engine";
import type { QuotationItemInput } from "../schemas";
import { CATEGORY_LABELS, DISCOUNT_TYPES, QUOTATION_CATEGORIES, QUOTATION_UNITS, UNIT_LABELS, type DiscountType } from "../status";
import { QuotationLineGroups } from "./quotation-lines";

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

const CARD ="rounded-[14px] border bg-card";
const SELECT = "h-11 w-full rounded-[10px] border border-input bg-card px-3 text-[15px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const FIELD = "h-[46px] rounded-[10px] bg-card text-[15px]";
const FOOT_LINK = "inline-flex min-h-11 items-center gap-1 text-sm text-primary hover:underline disabled:opacity-50";
const validNumber = (v: string | null | undefined) => v !== null && v !== undefined && v.trim() !== "" && isDecimalText(v);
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

  const money = (v: string | null) => moneySq(v, currency);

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

  const optionalField = (key: "laborHourlyRate" | "laborMinutesPerPart" | "laborMinutesPerCabinet" | "installationPerCabinet" | "installationPerCountertop" | "transportCost", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`pricing-${key}`} className="text-[13px] font-semibold">
        {label}
      </Label>
      <Input id={`pricing-${key}`} className={FIELD} inputMode="decimal" value={pricing[key] ?? ""} placeholder={L.notSet} onChange={(e) => setPricingField(key, e.target.value.trim() === "" ? null : e.target.value)} />
    </div>
  );

  const margin = (item: QuotationItemInput) => {
    if (!validNumber(item.unitCost) || !validNumber(item.unitPrice)) return null;
    const cost = dec(item.unitCost as string);
    if (compare(cost, ZERO) === 0) return null;
    const diff = sub(dec(item.unitPrice as string), cost);
    return `${toFixed(div(mul(diff, dec(100)), cost), 0)} %`;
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
          <div className="mt-2 flex flex-wrap items-center gap-x-5 border-t border-[#eeede8] pt-2">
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

        <section aria-labelledby="offer-total" className={cn(CARD, "flex flex-[1_1_320px] flex-col gap-3.5 p-5 lg:max-w-[380px]")}>
          <h2 id="offer-total" className="text-base font-semibold">
            {L.total}
          </h2>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{L.cost}</span>
            <span className="tabular-nums">{totals?.costTotal ? money(totals.costTotal) : L.costIncomplete}</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="offer-margin" className="text-[13px] font-semibold">
                {L.profit}
              </Label>
              <span className="text-[15px] font-semibold tabular-nums">{marginValue} %</span>
            </div>
            <input id="offer-margin" type="range" min={0} max={60} step={1} value={marginValue} onChange={(e) => setMargin(e.target.value)} className="h-11 w-full accent-primary" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="offer-discount" className="text-[13px] font-semibold">
                {L.discount} {discountType === "amount" ? `(${currency === "EUR" ? "€" : currency})` : "(%)"}
              </Label>
              <Input
                id="offer-discount"
                className={cn(FIELD, "text-right")}
                inputMode="decimal"
                aria-invalid={discountValue.trim() !== "" && !validNumber(discountValue)}
                value={discountType === "none" ? "0" : discountValue}
                onChange={(e) => {
                  const v = e.target.value;
                  setDiscountValue(v);
                  if (discountType === "none" && v.trim() !== "" && v.trim() !== "0") setDiscountType("percent");
                  if (discountType === "percent" && (v.trim() === "" || Number(v) === 0)) setDiscountType("none");
                  touch();
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="offer-vat" className="text-[13px] font-semibold">
                {L.vat} (%)
              </Label>
              <Input id="offer-vat" className={cn(FIELD, "text-right")} inputMode="decimal" aria-invalid={taxRate !== "" && !validNumber(taxRate)} value={taxRate} onChange={(e) => (setTaxRate(e.target.value), touch())} />
            </div>
          </div>
          <div className="border-t pt-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold">{L.clientTotal}</span>
              <span className="text-[26px] font-bold tabular-nums" aria-live="polite">
                {totals ? money(totals.total) : "—"}
              </span>
            </div>
            {totals === null && <p className="mt-1 text-[13px] text-destructive">{L.fixValues}</p>}
            {totals && totals.missingPrices > 0 && <p className="mt-1 text-[13px] text-attention-foreground">{L.missingPrices(totals.missingPrices)}</p>}
            {totals?.errors.map((e) => (
              <p key={e} className="mt-1 text-[13px] text-destructive">
                {e}
              </p>
            ))}
            <p className="mt-1 text-[13px] text-muted-foreground">
              {validUntil ? (validDays !== null && validDays >= 0 ? L.validFor(validDays, formatDateSq(validUntil)) : L.validUntil(formatDateSq(validUntil))) : L.noValidity}
            </p>
          </div>
          <Button className="h-[52px] rounded-xl text-base" disabled={!canSend} onClick={() => setSending(true)}>
            {L.send}
          </Button>
          {pdfBlocked ? (
            <Button variant="outline" className="h-[46px] rounded-xl bg-card text-[15px]" disabled title={pdfBlocked}>
              {L.downloadPdf}
            </Button>
          ) : (
            <a href={`/quotations/${quotationId}/pdf`} className="inline-flex h-[46px] items-center justify-center rounded-xl border border-input bg-card text-[15px] font-medium hover:bg-muted">
              {L.downloadPdf}
            </a>
          )}
        </section>
      </div>

      {showParts && (
        <div id="offer-parts" className="space-y-[22px]">
          <section aria-labelledby="offer-parts-title" className={cn(CARD, "space-y-3 p-5")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="offer-parts-title" className="text-base font-semibold">
                {L.partsTitle}
              </h2>
              <Button variant="outline" className="h-11 rounded-xl bg-card" onClick={addManual} disabled={pending}>
                <Plus aria-hidden /> {L.addLine.replace("+ ", "")}
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-2">{L.colDescription}</th>
                    <th className="pr-2">{L.colCategory}</th>
                    <th className="pr-2 text-right">{L.colQty}</th>
                    <th className="pr-2">{L.colUnit}</th>
                    <th className="pr-2 text-right" title={L.internalOnly}>
                      {L.colUnitCost}
                    </th>
                    <th className="pr-2 text-right">{L.colUnitPrice}</th>
                    <th className="pr-2 text-right" title={L.internalOnly}>
                      {L.colMargin}
                    </th>
                    <th className="pr-2 text-right">{L.colTotal}</th>
                    <th className="sr-only">{L.colActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id} className="border-t align-top">
                      <td className="py-1.5 pr-2">
                        <Input value={item.description} maxLength={500} aria-label={L.colDescription} onChange={(e) => updateItem(item.id, { description: e.target.value })} />
                        {item.sourceReference && <p className="mt-0.5 text-[11px] text-muted-foreground">{item.sourceReference}</p>}
                      </td>
                      <td className="py-1.5 pr-2">
                        <select className="h-9 rounded-md border border-input bg-card px-2 text-sm" aria-label={L.colCategory} value={item.category} onChange={(e) => updateItem(item.id, { category: e.target.value as QuotationItemInput["category"] })}>
                          {QUOTATION_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_LABELS[c]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="w-24 py-1.5 pr-2">
                        <Input className="text-right" inputMode="decimal" aria-label={L.colQty} aria-invalid={!validNumber(item.quantity)} value={item.quantity} onChange={(e) => updateItem(item.id, { quantity: e.target.value })} />
                      </td>
                      <td className="py-1.5 pr-2">
                        <select className="h-9 rounded-md border border-input bg-card px-2 text-sm" aria-label={L.colUnit} value={item.unit} onChange={(e) => updateItem(item.id, { unit: e.target.value as QuotationItemInput["unit"] })}>
                          {QUOTATION_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {UNIT_LABELS[u]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="w-28 py-1.5 pr-2 text-right">
                        {item.costSource?.kind === "manual" ? (
                          <Input className="text-right" inputMode="decimal" aria-label={L.colUnitCost} placeholder="—" value={item.unitCost ?? ""} onChange={(e) => updateItem(item.id, { unitCost: e.target.value.trim() === "" ? null : e.target.value })} />
                        ) : (
                          <span className="tabular-nums text-muted-foreground">{item.unitCost ?? "—"}</span>
                        )}
                      </td>
                      <td className="w-28 py-1.5 pr-2">
                        <Input
                          className="text-right"
                          inputMode="decimal"
                          aria-label={L.colUnitPrice}
                          placeholder={L.missing}
                          aria-invalid={item.unitPrice === null || !validNumber(item.unitPrice)}
                          value={item.unitPrice ?? ""}
                          onChange={(e) => updateItem(item.id, { unitPrice: e.target.value.trim() === "" ? null : e.target.value })}
                        />
                      </td>
                      <td className="py-1.5 pr-2 text-right text-xs text-muted-foreground tabular-nums">{margin(item) ?? "—"}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">
                        {item.unitPrice === null ? <span className="text-attention-foreground">{L.priceMissing}</span> : money(totals?.lines[index]?.totalPrice ?? null)}
                      </td>
                      <td className="py-1.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={L.remove(item.description)}
                          onClick={() => {
                            setItems((list) => list.filter((i) => i.id !== item.id));
                            touch();
                          }}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-muted-foreground">
                        {L.noLines}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-[22px] lg:grid-cols-2">
            <section aria-labelledby="offer-pricing" className={cn(CARD, "space-y-4 p-5")}>
              <h2 id="offer-pricing" className="text-base font-semibold">
                {L.pricingTitle}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {optionalField("laborHourlyRate", L.laborRate(currency))}
                {optionalField("laborMinutesPerPart", L.laborPerPart)}
                {optionalField("laborMinutesPerCabinet", L.laborPerCabinet)}
              </div>
              <label className="flex min-h-11 items-center gap-2 text-[15px]">
                <input type="checkbox" className="size-4 accent-primary" checked={pricing.includeInstallation} onChange={(e) => setPricingField("includeInstallation", e.target.checked)} /> {L.includeInstallation}
              </label>
              {pricing.includeInstallation && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {optionalField("installationPerCabinet", L.perCabinet(currency))}
                  {optionalField("installationPerCountertop", L.perCountertop(currency))}
                </div>
              )}
              <label className="flex min-h-11 items-center gap-2 text-[15px]">
                <input type="checkbox" className="size-4 accent-primary" checked={pricing.includeTransport} onChange={(e) => setPricingField("includeTransport", e.target.checked)} /> {L.includeTransport}
              </label>
              {pricing.includeTransport && <div className="grid gap-3 sm:grid-cols-2">{optionalField("transportCost", L.transportCost(currency))}</div>}
              <div className="space-y-2">
                <p className="text-[13px] font-semibold">{L.extras}</p>
                {pricing.extras.map((extra, i) => (
                  <div key={i} className="flex gap-2">
                    <Input aria-label={L.extraDescription} value={extra.description} onChange={(e) => setPricingField("extras", pricing.extras.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                    <Input aria-label={L.extraAmount} className="w-32 text-right" inputMode="decimal" value={extra.amount} onChange={(e) => setPricingField("extras", pricing.extras.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    <Button variant="ghost" size="icon-sm" aria-label={L.removeExtra} onClick={() => setPricingField("extras", pricing.extras.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" className="h-11 rounded-xl bg-card" onClick={() => setPricingField("extras", [...pricing.extras, { description: "", amount: "0" }])}>
                  <Plus aria-hidden /> {L.addExtra}
                </Button>
              </div>
              <p className="text-[13px] text-muted-foreground">{L.pricingNote}</p>
              <div className="space-y-1.5">
                <Label htmlFor="internal-notes" className="text-[13px] font-semibold">
                  {L.internalNotes}
                </Label>
                <Textarea id="internal-notes" maxLength={5000} value={internalNotes} onChange={(e) => (setInternalNotes(e.target.value), touch())} />
              </div>
            </section>

            <section aria-labelledby="offer-terms" className={cn(CARD, "space-y-4 p-5")}>
              <h2 id="offer-terms" className="text-base font-semibold">
                {L.termsTitle}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="discount-type" className="text-[13px] font-semibold">
                    {L.discountType}
                  </Label>
                  <select id="discount-type" className={SELECT} value={discountType} onChange={(e) => (setDiscountType(e.target.value as DiscountType), touch())}>
                    {DISCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t === "none" ? L.discountNone : t === "percent" ? L.discountPercent : L.discountAmount(currency)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="valid-until" className="text-[13px] font-semibold">
                    {L.validUntilField}
                  </Label>
                  <Input id="valid-until" type="date" className={FIELD} value={validUntil} onChange={(e) => (setValidUntil(e.target.value), touch())} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-[13px] font-semibold">
                  {L.notes}
                </Label>
                <Textarea id="notes" maxLength={5000} value={notes} onChange={(e) => (setNotes(e.target.value), touch())} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="terms" className="text-[13px] font-semibold">
                  {L.terms}
                </Label>
                <Textarea id="terms" maxLength={10000} rows={5} value={terms} onChange={(e) => (setTerms(e.target.value), touch())} />
              </div>
            </section>
          </div>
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
