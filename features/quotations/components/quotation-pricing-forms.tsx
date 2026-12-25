"use client";

import { Plus, Trash2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { OFFER_LABELS as L } from "../labels";
import type { PricingConfig } from "../pricing/engine";
import { DISCOUNT_TYPES, type DiscountType } from "../status";
import { CARD, FIELD } from "./quotation-editor-shared";

const SELECT = "h-11 w-full rounded-[10px] border border-input bg-card px-3 text-[15px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

type Text = Dispatch<SetStateAction<string>>;
type Props = {
  currency: string;
  pricing: PricingConfig;
  setPricingField: <K extends keyof PricingConfig>(key: K, value: PricingConfig[K]) => void;
  discountType: DiscountType;
  setDiscountType: Dispatch<SetStateAction<DiscountType>>;
  validUntil: string;
  setValidUntil: Text;
  notes: string;
  setNotes: Text;
  terms: string;
  setTerms: Text;
  internalNotes: string;
  setInternalNotes: Text;
  touch: () => void;
};

export function QuotationPricingForms({ currency, pricing, setPricingField, discountType, setDiscountType, validUntil, setValidUntil, notes, setNotes, terms, setTerms, internalNotes, setInternalNotes, touch }: Props) {
  const optionalField = (key: "laborHourlyRate" | "laborMinutesPerPart" | "laborMinutesPerCabinet" | "installationPerCabinet" | "installationPerCountertop" | "transportCost", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`pricing-${key}`} className="text-[13px] font-semibold">
        {label}
      </Label>
      <Input id={`pricing-${key}`} className={FIELD} inputMode="decimal" value={pricing[key] ?? ""} placeholder={L.notSet} onChange={(e) => setPricingField(key, e.target.value.trim() === "" ? null : e.target.value)} />
    </div>
  );

  return (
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
  );
}
