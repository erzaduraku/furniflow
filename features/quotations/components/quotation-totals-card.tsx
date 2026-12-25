"use client";

import type { Dispatch, SetStateAction } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { moneySq, OFFER_LABELS as L } from "../labels";
import type { QuotationTotals } from "../pricing/engine";
import type { DiscountType } from "../status";
import { CARD, FIELD, validNumber } from "./quotation-editor-shared";

type Props = {
  quotationId: string;
  currency: string;
  totals: QuotationTotals | null;
  marginValue: number;
  setMargin: (pct: string) => void;
  discountType: DiscountType;
  setDiscountType: Dispatch<SetStateAction<DiscountType>>;
  discountValue: string;
  setDiscountValue: Dispatch<SetStateAction<string>>;
  taxRate: string;
  setTaxRate: Dispatch<SetStateAction<string>>;
  touch: () => void;
  validUntil: string;
  validDays: number | null;
  canSend: boolean;
  setSending: Dispatch<SetStateAction<boolean>>;
  pdfBlocked: string | null;
};

export function QuotationTotalsCard({ quotationId, currency, totals, marginValue, setMargin, discountType, setDiscountType, discountValue, setDiscountValue, taxRate, setTaxRate, touch, validUntil, validDays, canSend, setSending, pdfBlocked }: Props) {
  const money = (v: string | null) => moneySq(v, currency);
  return (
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
  );
}
