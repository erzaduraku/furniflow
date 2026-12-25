import { cn } from "@/lib/utils";
import { add, dec, toFixed, ZERO } from "@/lib/money/decimal";

import { LINE_GROUPS, moneySq, OFFER_LABELS as L } from "../labels";
import { isGeneratedItem } from "../payload";
import { lineTotal } from "../pricing/engine";
import type { QuotationCategory } from "../status";

export type SummaryItem = { category: QuotationCategory; description: string; quantity: string; unitPrice: string | null; sourceReference: string | null };

type Group = { key: string; label: string; hint: string; generated: boolean; total: string | null; count: number };

export function groupLines(items: readonly SummaryItem[]): Group[] {
  return LINE_GROUPS.flatMap((g) => {
    const rows = items.filter((i) => g.categories.includes(i.category));
    if (rows.length === 0) return [];
    const generated = rows.every((r) => isGeneratedItem(r));
    const names = [...new Set(rows.map((r) => r.description.trim()).filter(Boolean))];
    const hint = g.key === "labor" && generated ? L.laborHint : `${L.units(rows.length)} · ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` +${names.length - 3}` : ""}`;
    let sum = ZERO;
    let complete = true;
    for (const r of rows) {
      const t = lineTotal(r.quantity, r.unitPrice);
      if (t === null) complete = false;
      else sum = add(sum, dec(t));
    }
    return [{ key: g.key, label: g.label, hint, generated, total: complete ? toFixed(sum, 2) : null, count: rows.length }];
  });
}

export const SOURCE_CHIP = "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold";

/** The short list of the design: one row per kind of work, with where its price comes from. */
export function QuotationLineGroups({ items, currency }: { items: readonly SummaryItem[]; currency: string }) {
  const groups = groupLines(items);
  if (groups.length === 0) return <p className="py-6 text-center text-[15px] text-muted-foreground">{L.noLines}</p>;
  return (
    <ul>
      {groups.map((g) => (
        <li key={g.key} className="flex items-center gap-3 border-b border-[#eeede8] px-1 py-3.5 last:border-b-0">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{g.label}</p>
            <p className="truncate text-[13px] text-muted-foreground">{g.hint}</p>
          </div>
          <span className={cn(SOURCE_CHIP, g.generated ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground")}>{g.generated ? L.fromDesign : L.manual}</span>
          <span className={cn("w-[110px] shrink-0 text-right text-[15px] tabular-nums", g.total === null && "text-attention-foreground")}>{g.total === null ? L.noPrice : moneySq(g.total, currency)}</span>
        </li>
      ))}
    </ul>
  );
}
