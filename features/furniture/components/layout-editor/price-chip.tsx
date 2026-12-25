"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { estimateKitchen, type KitchenPricing } from "@/features/kitchen/price";
import { dec, formatMoney, sub, toFixed } from "@/lib/money/decimal";

import { changeCause, type ChangeCause } from "../../editor/design-changes";
import { useLayoutEditor } from "../../editor/layout-store";

const CAUSE: Record<ChangeCause, string> = {
  handles: "nga dorezat e reja",
  hardware: "nga hekurishtet e reja",
  materials: "nga materialet e reja",
  other: "nga ndryshimet",
};

/** "Totali X €" and, after a change, the difference against how the room was opened. Click → Oferta. */
export function PriceChip({ pricing, href }: { pricing: KitchenPricing; href: string }) {
  const doc = useLayoutEditor((s) => s.doc);
  // The document as first shown; the difference is counted from it.
  const [opened, setOpened] = useState(doc);
  if (doc && opened?.roomId !== doc.roomId) setOpened(doc);
  const before = useMemo(() => (opened ? estimateKitchen(opened, pricing) : null), [opened, pricing]);
  const now = useMemo(() => (doc ? estimateKitchen(doc, pricing) : null), [doc, pricing]);
  if (!doc || !opened || !now?.total || !pricing.offer) return null;

  const delta = now.amount && before?.amount ? sub(dec(now.amount), dec(before.amount)) : dec(0);
  const sign = delta > dec(0) ? "+" : "−";
  return (
    <Link href={href} title="Çmimi ndryshon sa herë ndryshon kuzhina" className="flex min-h-11 flex-col items-end justify-center rounded-lg border px-3 leading-tight hover:bg-muted">
      <span className="text-sm font-bold text-primary">Totali {now.total}</span>
      {delta !== dec(0) && (
        <span className="text-[11px] text-muted-foreground">
          {sign}{formatMoney(toFixed(delta < dec(0) ? -delta : delta, 2), pricing.offer.config.currency)} {CAUSE[changeCause(opened, doc)]}
        </span>
      )}
      {now.missing > 0 && <span className="text-[11px] font-semibold text-attention-foreground">{now.missing} pa çmim</span>}
    </Link>
  );
}
