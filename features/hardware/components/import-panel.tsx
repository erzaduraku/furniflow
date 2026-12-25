"use client";

import { useMemo, useState, useTransition } from "react";

import { designButton, Hint } from "@/components/layout/design";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORY_LABELS, UNIT_LABELS, type PriceItem } from "@/lib/hardware/price-item";
import { diffLists, FIELD_LABELS, guessMapping, IMPORT_FIELDS, mapRows, parseCsv, REQUIRED_FIELDS, type ColumnMapping } from "@/lib/hardware/price-list";

import { importAndActivatePriceList } from "../actions";
import { PRICE_LIST_LABELS } from "../labels";

const L = PRICE_LIST_LABELS.importer;

/** Reads the file in the browser: Excel through read-excel-file, CSV as UTF-8 or Windows-1250. */
async function readRows(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    const text = new TextDecoder("utf-8").decode(bytes);
    return parseCsv(text.includes("�") ? new TextDecoder("windows-1250").decode(bytes) : text);
  }
  const { readSheet } = await import("read-excel-file/browser");
  return (await readSheet(file)) as unknown[][];
}

export function ImportPanel({ current, supplier: currentSupplier, onDone }: { current: readonly PriceItem[]; supplier: string; onDone: () => void }) {
  const [file, setFile] = useState<{ name: string; rows: unknown[][] } | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [supplier, setSupplier] = useState(currentSupplier);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const header = file?.rows[0] ?? [];
  const parsed = useMemo(() => (file ? mapRows(file.rows.slice(1), mapping) : null), [file, mapping]);
  const ready = !!parsed && REQUIRED_FIELDS.every((f) => mapping[f] !== undefined);
  const diff = ready ? diffLists(current, parsed.items) : null;

  async function choose(chosen: File | undefined) {
    setError(null);
    setFile(null);
    if (!chosen) return;
    try {
      const rows = await readRows(chosen);
      const guessed = guessMapping(rows[0] ?? []);
      setFile({ name: chosen.name, rows });
      setMapping(guessed);
      const found = mapRows(rows.slice(1), guessed).supplier;
      if (found) setSupplier(found);
    } catch {
      setError(L.unreadable);
    }
  }

  function save() {
    if (!parsed || !file) return;
    if (!parsed.items.length) return setError(L.empty);
    if (parsed.items.length > 5000) return setError(L.tooMany);
    startSaving(async () => {
      const result = await importAndActivatePriceList({ supplier, name: file.name, items: parsed.items });
      if (result.ok) onDone();
      else setError(result.error);
    });
  }

  return (
    <section className="space-y-4 rounded-card border bg-card p-4.5">
      <h2 className="font-bold">{L.title}</h2>
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="price-file">{L.file}</Label>
          <Input id="price-file" type="file" accept=".xlsx,.csv" className="h-11" onChange={(e) => void choose(e.target.files?.[0])} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="price-supplier">{L.supplierName}</Label>
          <Input id="price-supplier" value={supplier} maxLength={200} className="h-11" onChange={(e) => setSupplier(e.target.value)} />
        </div>
      </div>

      {file && (
        <fieldset className="space-y-2">
          <legend className="font-semibold">{L.mapping}</legend>
          <Hint>{L.mappingHint}</Hint>
          <div className="flex flex-wrap gap-3">
            {IMPORT_FIELDS.map((field) => (
              <label key={field} className="grid gap-1 text-sm font-semibold text-ink-2">
                {FIELD_LABELS[field]}
                <select
                  className="h-11 min-w-44 rounded-lg border border-line-strong bg-card px-2 font-normal"
                  value={mapping[field] ?? ""}
                  onChange={(e) => setMapping({ ...mapping, [field]: e.target.value === "" ? undefined : Number(e.target.value) })}
                >
                  <option value="">{L.notInFile}</option>
                  {header.map((title, i) => (
                    <option key={i} value={i}>{String(title ?? i + 1)}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {ready && diff && (
        <div className="space-y-3 text-sm">
          <p className="font-semibold">{L.diff}: {[L.added(diff.added.length), L.changed(diff.changed.length), L.removed(diff.removed.length), L.unchanged(diff.unchanged)].join(" · ")}</p>
          {diff.changed.length > 0 && (
            <ul className="max-h-40 overflow-auto">
              {diff.changed.slice(0, 100).map(({ item, from }) => (
                <li key={item.code}>{item.code} · {item.name}: {L.priceChange(from, item.price)}</li>
              ))}
            </ul>
          )}
          <p className="font-semibold">{L.preview}</p>
          <ul className="divide-y divide-line-soft">
            {parsed.items.slice(0, 8).map((i) => (
              <li key={i.code} className="flex flex-wrap gap-x-3 py-1.5">
                <span className="font-semibold">{i.code}</span>
                <span className="flex-1">{i.name}</span>
                <span>{CATEGORY_LABELS[i.category]} · {UNIT_LABELS[i.unit]}</span>
                <span>{i.price ?? "—"}</span>
              </li>
            ))}
          </ul>
          {parsed.errors.length > 0 && (
            <div className="rounded-lg bg-attention-soft p-3 text-attention-foreground">
              <p className="font-semibold">{L.errors(parsed.errors.length)}</p>
              {parsed.errors.slice(0, 8).map((e) => <p key={e.row}>{L.errorRow(e.row, e.message)}</p>)}
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className={designButton()} disabled={!ready || saving || !supplier.trim()} onClick={save}>
          {saving ? L.saving : L.activate}
        </button>
        <button type="button" className={designButton("secondary")} onClick={onDone}>{L.cancel}</button>
      </div>
    </section>
  );
}
