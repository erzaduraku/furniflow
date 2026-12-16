"use client";

import { AlertTriangle, Calculator, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { compare, dec, div, formatMoney, isDecimalText, mul, sub, toFixed, ZERO } from "@/lib/money/decimal";

import { previewGeneratedLines, saveQuotationDraft } from "../actions/quotation-actions";
import { isGeneratedItem } from "../payload";
import { calculateTotals, type PricingConfig, type PricingIssue } from "../pricing/engine";
import type { QuotationItemInput } from "../schemas";
import { CATEGORY_LABELS, DISCOUNT_TYPES, QUOTATION_CATEGORIES, QUOTATION_UNITS, UNIT_LABELS, type DiscountType } from "../status";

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

const SELECT = "h-8 rounded-md border border-input bg-transparent px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const validNumber = (v: string | null | undefined) => v !== null && v !== undefined && v.trim() !== "" && isDecimalText(v);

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

  const money = (v: string | null) => formatMoney(v, currency);

  const recalc = () => {
    setMessage(undefined);
    startTransition(async () => {
      const result = await previewGeneratedLines(quotationId, pricing);
      if (!result.ok) return setMessage({ kind: "error", text: result.error });
      setItems((list) => [...result.items, ...list.filter((i) => !isGeneratedItem(i))]);
      setSnapshotId(result.snapshotId);
      setIssues(result.issues);
      touch();
      setMessage({ kind: "ok", text: "Items recalculated from the current manufacturing data. Save to keep them." });
    });
  };

  const save = () => {
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveQuotationDraft(
        quotationId,
        updatedAt,
        { items, discountType, discountValue: discountType === "none" ? "0" : discountValue, taxRate, validUntil: validUntil || null, notes, terms, internalNotes, pricing },
        snapshotId,
      );
      if (!result.ok) return setMessage({ kind: "error", text: result.error });
      setUpdatedAt(result.updatedAt);
      setDirty(false);
      setMessage({ kind: "ok", text: "Saved." });
      router.refresh();
    });
  };

  const addManual = () => {
    setItems((list) => [
      ...list,
      { id: crypto.randomUUID(), description: "", category: "other", quantity: "1", unit: "pcs", unitPrice: null, unitCost: null, sourceReference: null, costSource: { kind: "manual" } },
    ]);
    touch();
  };

  const setPricingField = <K extends keyof PricingConfig>(key: K, value: PricingConfig[K]) => {
    setPricing((p) => ({ ...p, [key]: value }));
    touch();
  };
  const optionalField = (key: "marginPct" | "laborHourlyRate" | "laborMinutesPerPart" | "laborMinutesPerCabinet" | "installationPerCabinet" | "installationPerCountertop" | "transportCost", label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`pricing-${key}`} className="text-xs">
        {label}
      </Label>
      <Input id={`pricing-${key}`} inputMode="decimal" value={pricing[key] ?? ""} placeholder="Not set" onChange={(e) => setPricingField(key, e.target.value.trim() === "" ? null : e.target.value)} />
    </div>
  );

  const margin = (item: QuotationItemInput) => {
    if (!validNumber(item.unitCost) || !validNumber(item.unitPrice)) return null;
    const cost = dec(item.unitCost as string);
    if (compare(cost, ZERO) === 0) return null;
    const diff = sub(dec(item.unitPrice as string), cost);
    return `${toFixed(div(mul(diff, dec(100)), cost), 0)} %`;
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Items</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={recalc} disabled={pending}>
              <Calculator aria-hidden /> Recalculate from manufacturing
            </Button>
            <Button variant="outline" size="sm" onClick={addManual} disabled={pending}>
              <Plus aria-hidden /> Add item
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {issues.length > 0 && (
            <Alert>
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-2">Description</th>
                  <th className="pr-2">Category</th>
                  <th className="pr-2 text-right">Qty</th>
                  <th className="pr-2">Unit</th>
                  <th className="pr-2 text-right" title="Internal, never shown to the customer">Unit cost</th>
                  <th className="pr-2 text-right">Unit price</th>
                  <th className="pr-2 text-right" title="Internal">Margin</th>
                  <th className="pr-2 text-right">Total</th>
                  <th className="sr-only">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={item.id} className="border-t align-top">
                    <td className="py-1.5 pr-2">
                      <Input value={item.description} maxLength={500} aria-label="Description" onChange={(e) => updateItem(item.id, { description: e.target.value })} />
                      {item.sourceReference && <p className="mt-0.5 text-[11px] text-muted-foreground">{item.sourceReference}</p>}
                    </td>
                    <td className="py-1.5 pr-2">
                      <select className={SELECT} aria-label="Category" value={item.category} onChange={(e) => updateItem(item.id, { category: e.target.value as QuotationItemInput["category"] })}>
                        {QUOTATION_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-24 py-1.5 pr-2">
                      <Input className="text-right" inputMode="decimal" aria-label="Quantity" aria-invalid={!validNumber(item.quantity)} value={item.quantity} onChange={(e) => updateItem(item.id, { quantity: e.target.value })} />
                    </td>
                    <td className="py-1.5 pr-2">
                      <select className={SELECT} aria-label="Unit" value={item.unit} onChange={(e) => updateItem(item.id, { unit: e.target.value as QuotationItemInput["unit"] })}>
                        {QUOTATION_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {UNIT_LABELS[u]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-28 py-1.5 pr-2 text-right">
                      {item.costSource?.kind === "manual" ? (
                        <Input className="text-right" inputMode="decimal" aria-label="Unit cost" placeholder="—" value={item.unitCost ?? ""} onChange={(e) => updateItem(item.id, { unitCost: e.target.value.trim() === "" ? null : e.target.value })} />
                      ) : (
                        <span className="tabular-nums text-muted-foreground">{item.unitCost ?? "—"}</span>
                      )}
                    </td>
                    <td className="w-28 py-1.5 pr-2">
                      <Input
                        className="text-right"
                        inputMode="decimal"
                        aria-label="Unit price"
                        placeholder="Missing"
                        aria-invalid={item.unitPrice === null || !validNumber(item.unitPrice)}
                        value={item.unitPrice ?? ""}
                        onChange={(e) => updateItem(item.id, { unitPrice: e.target.value.trim() === "" ? null : e.target.value })}
                      />
                    </td>
                    <td className="py-1.5 pr-2 text-right text-xs text-muted-foreground tabular-nums">{margin(item) ?? "—"}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {item.unitPrice === null ? <span className="text-amber-700">Price missing</span> : money(totals?.lines[index]?.totalPrice ?? null)}
                    </td>
                    <td className="py-1.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${item.description || "item"}`}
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
                      No items yet. Recalculate from manufacturing or add items manually.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pricing (internal)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {optionalField("marginPct", "Profit margin %")}
              {optionalField("laborHourlyRate", `Labor rate per hour (${currency})`)}
              {optionalField("laborMinutesPerPart", "Labor minutes per part")}
              {optionalField("laborMinutesPerCabinet", "Labor minutes per cabinet")}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={pricing.includeInstallation} onChange={(e) => setPricingField("includeInstallation", e.target.checked)} /> Include installation
            </label>
            {pricing.includeInstallation && (
              <div className="grid gap-3 sm:grid-cols-2">
                {optionalField("installationPerCabinet", `Per cabinet (${currency})`)}
                {optionalField("installationPerCountertop", `Per countertop (${currency})`)}
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={pricing.includeTransport} onChange={(e) => setPricingField("includeTransport", e.target.checked)} /> Include transport
            </label>
            {pricing.includeTransport && <div className="grid gap-3 sm:grid-cols-2">{optionalField("transportCost", `Transport cost (${currency})`)}</div>}
            <div className="space-y-2">
              <p className="text-sm font-medium">Additional expenses (cost)</p>
              {pricing.extras.map((extra, i) => (
                <div key={i} className="flex gap-2">
                  <Input aria-label="Expense description" value={extra.description} onChange={(e) => setPricingField("extras", pricing.extras.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                  <Input aria-label="Expense amount" className="w-32 text-right" inputMode="decimal" value={extra.amount} onChange={(e) => setPricingField("extras", pricing.extras.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                  <Button variant="ghost" size="icon-sm" aria-label="Remove expense" onClick={() => setPricingField("extras", pricing.extras.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setPricingField("extras", [...pricing.extras, { description: "", amount: "0" }])}>
                <Plus aria-hidden /> Add expense
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Pricing changes apply to generated items after “Recalculate from manufacturing”.</p>
            <div className="space-y-1">
              <Label htmlFor="internal-notes">Internal notes (never shown to the customer)</Label>
              <Textarea id="internal-notes" maxLength={5000} value={internalNotes} onChange={(e) => (setInternalNotes(e.target.value), touch())} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Customer terms and totals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="discount-type" className="text-xs">
                  Discount
                </Label>
                <select id="discount-type" className={`${SELECT} h-9 w-full`} value={discountType} onChange={(e) => (setDiscountType(e.target.value as DiscountType), touch())}>
                  {DISCOUNT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t === "none" ? "None" : t === "percent" ? "Percent" : `Amount (${currency})`}
                    </option>
                  ))}
                </select>
              </div>
              {discountType !== "none" && (
                <div className="space-y-1">
                  <Label htmlFor="discount-value" className="text-xs">
                    {discountType === "percent" ? "Discount %" : "Discount amount"}
                  </Label>
                  <Input id="discount-value" inputMode="decimal" className="text-right" value={discountValue} onChange={(e) => (setDiscountValue(e.target.value), touch())} />
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="tax-rate" className="text-xs">
                  Tax rate % (empty = no tax)
                </Label>
                <Input id="tax-rate" inputMode="decimal" className="text-right" value={taxRate} onChange={(e) => (setTaxRate(e.target.value), touch())} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="valid-until" className="text-xs">
                  Valid until
                </Label>
                <Input id="valid-until" type="date" value={validUntil} onChange={(e) => (setValidUntil(e.target.value), touch())} />
              </div>
            </div>

            <dl className="space-y-1 rounded-md bg-muted/40 p-3 text-sm tabular-nums">
              {totals ? (
                <>
                  <Row label="Subtotal" value={money(totals.subtotal)} />
                  {discountType !== "none" && <Row label="Discount" value={`-${money(totals.discount)}`} />}
                  {taxRate && <Row label={`Tax (${taxRate} %)`} value={money(totals.taxAmount)} />}
                  <Row label="Total" value={money(totals.total)} strong />
                  <Row label="Internal cost" value={totals.costTotal ? money(totals.costTotal) : "incomplete"} muted />
                  {totals.missingPrices > 0 && (
                    <p className="pt-1 text-amber-700">
                      {totals.missingPrices} item{totals.missingPrices > 1 ? "s" : ""} without a price: the total is incomplete and the quotation cannot be sent.
                    </p>
                  )}
                  {totals.errors.map((e) => (
                    <p key={e} className="text-destructive">
                      {e}
                    </p>
                  ))}
                </>
              ) : (
                <p className="text-destructive">Fix the highlighted values to see totals.</p>
              )}
            </dl>

            <div className="space-y-1">
              <Label htmlFor="notes">Notes for the customer</Label>
              <Textarea id="notes" maxLength={5000} value={notes} onChange={(e) => (setNotes(e.target.value), touch())} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="terms">Terms and conditions</Label>
              <Textarea id="terms" maxLength={10000} rows={5} value={terms} onChange={(e) => (setTerms(e.target.value), touch())} />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-background/95 py-3 backdrop-blur">
        {message && (
          <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {message.text}
          </p>
        )}
        {dirty && !message && <p className="text-sm text-muted-foreground">Unsaved changes</p>}
        <Button onClick={save} disabled={pending || !dirty || invalidItems.length > 0}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          Save draft
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "border-t pt-1 font-semibold" : ""} ${muted ? "text-muted-foreground" : ""}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
