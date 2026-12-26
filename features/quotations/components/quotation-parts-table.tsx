"use client";

import { Plus, Trash2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compare, dec, div, mul, sub, toFixed, ZERO } from "@/lib/money/decimal";
import { cn } from "@/lib/utils";

import { moneySq, OFFER_LABELS as L } from "../labels";
import type { QuotationTotals } from "../pricing/engine";
import type { QuotationItemInput } from "../schemas";
import { CATEGORY_LABELS, QUOTATION_CATEGORIES, QUOTATION_UNITS, UNIT_LABELS } from "../status";
import { CARD, validNumber } from "./quotation-editor-shared";

type Props = {
  items: QuotationItemInput[];
  setItems: Dispatch<SetStateAction<QuotationItemInput[]>>;
  updateItem: (id: string, patch: Partial<QuotationItemInput>) => void;
  totals: QuotationTotals | null;
  currency: string;
  pending: boolean;
  addManual: () => void;
  touch: () => void;
};

const margin = (item: QuotationItemInput) => {
  if (!validNumber(item.unitCost) || !validNumber(item.unitPrice)) return null;
  const cost = dec(item.unitCost as string);
  if (compare(cost, ZERO) === 0) return null;
  const diff = sub(dec(item.unitPrice as string), cost);
  return `${toFixed(div(mul(diff, dec(100)), cost), 0)} %`;
};

export function QuotationPartsTable({ items, setItems, updateItem, totals, currency, pending, addManual, touch }: Props) {
  const money = (v: string | null) => moneySq(v, currency);
  return (
    <section aria-labelledby="offer-parts-title" className={cn(CARD, "space-y-3 p-5")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="offer-parts-title" className="text-base font-semibold">
          {L.partsTitle}
        </h2>
        <Button variant="outline" className="h-11 rounded-lg bg-card" onClick={addManual} disabled={pending}>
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
  );
}
