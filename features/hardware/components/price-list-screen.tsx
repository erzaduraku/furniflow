"use client";

import { useState } from "react";

import { Chip, designButton, Hint } from "@/components/layout/design";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY_LABELS, plain, UNIT_LABELS, type PriceCategory, type PriceItem } from "@/lib/hardware/price-item";
import { cn } from "@/lib/utils";

import { PRICE_LIST_LABELS as L } from "../labels";
import { ImportPanel } from "./import-panel";

export type PriceListView = { supplier: string; date: string; ageDays: number; items: PriceItem[]; newCodes: string[] } | null;

const FILTERS: (PriceCategory | "all")[] = ["all", "doreza", "shina", "mentesha", "kembe"];
const PAGE = 200;

export function PriceListScreen({ list, manual }: { list: PriceListView; manual: boolean }) {
  const text = manual ? L.manual : L;
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<PriceCategory | "all">("all");

  const items = list?.items ?? [];
  const fresh = new Set(list?.newCodes);
  const needle = plain(query);
  const rows = items.filter((i) => (category === "all" || i.category === category) && (!needle || plain(`${i.code} ${i.name}`).includes(needle)));
  const missing = items.filter((i) => i.price === null).length;
  const old = !!list && list.ageDays > 90;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">{L.title}</h1>
          <p className="text-[15px] text-muted-foreground">{text.subtitle}</p>
        </div>
        <button type="button" className={designButton()} onClick={() => setImporting(true)}>{L.upload}</button>
      </div>

      {importing && <ImportPanel current={items} supplier={list?.supplier ?? ""} onDone={() => setImporting(false)} />}

      <div className="flex flex-wrap gap-4">
        <section className="min-w-65 flex-1 rounded-card border bg-card p-4.5">
          <Hint>{L.supplier}</Hint>
          <p className="text-xl font-bold">{list?.supplier ?? L.noList}</p>
          <Hint>{list ? L.listSummary(items.length, list.date) : text.noListHint}</Hint>
        </section>
        <section className="min-w-65 flex-1 rounded-card border bg-card p-4.5">
          <Hint>{L.missing}</Hint>
          <p className={cn("text-xl font-bold", missing > 0 && "text-attention-foreground")}>{L.articles(missing)}</p>
          <Hint>{text.missingHint}</Hint>
        </section>
        <section className="min-w-65 flex-1 rounded-card border border-attention bg-attention-soft p-4.5 text-attention-foreground">
          <p className="text-[13px]">{L.reminder}</p>
          <p className="text-xl font-bold">{old ? L.reminderOld(list.ageDays) : L.reminderTitle}</p>
          <p className="text-[13px]">{text.reminderHint}</p>
        </section>
      </div>

      <section className="overflow-hidden rounded-card border bg-card">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Input aria-label={L.search} placeholder={L.search} value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 max-w-85" />
          <div role="group" aria-label={L.category} className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={category === f}
                onClick={() => setCategory(f)}
                className={cn("min-h-11 rounded-lg px-3.5 text-sm font-semibold text-ink-2", category === f && "bg-accent text-primary")}
              >
                {f === "all" ? L.all : CATEGORY_LABELS[f]}
              </button>
            ))}
          </div>
        </div>
        <Table>
          <TableHeader className="bg-background">
            <TableRow>
              <TableHead className="w-[13%]">{L.columns.code}</TableHead>
              <TableHead className="w-[37%]">{L.columns.name}</TableHead>
              <TableHead className="w-[13%]">{L.columns.category}</TableHead>
              <TableHead className="w-[9%]">{L.columns.unit}</TableHead>
              <TableHead className="w-[14%] text-right">{L.columns.price}</TableHead>
              <TableHead className="w-[14%]">{L.columns.status}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, PAGE).map((i) => (
              <TableRow key={i.code}>
                <TableCell>{i.code}</TableCell>
                <TableCell>{i.name}</TableCell>
                <TableCell>{CATEGORY_LABELS[i.category]}</TableCell>
                <TableCell>{UNIT_LABELS[i.unit]}</TableCell>
                <TableCell className="text-right">{i.price ?? "—"}</TableCell>
                <TableCell>
                  {i.price === null ? <Chip tone="attention">{L.missing}</Chip> : fresh.has(i.code) ? <Chip tone="info">{L.isNew}</Chip> : <Chip>{L.ok}</Chip>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">{L.empty}</p>}
        {rows.length > PAGE && <p className="p-4 text-sm text-muted-foreground">{L.moreRows(PAGE, rows.length)}</p>}
      </section>
      <Hint>{L.footer}</Hint>
    </>
  );
}
