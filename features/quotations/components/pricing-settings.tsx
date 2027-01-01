"use client";

import { Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Chip, designButton } from "@/components/layout/design";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FIELD } from "@/features/settings/components/settings-cards";
import { cn } from "@/lib/utils";

import { saveCatalogPrice, saveWorkshopSettings } from "../actions/pricing-actions";
import { AUTO_PRICING_FIELDS } from "../auto-pricing-fields";
import { PRICING_LABELS as L } from "../labels";
import type { CatalogPriceRow, WorkshopSettings } from "../queries/quotation-queries";
import { CATEGORY_LABELS, UNIT_LABELS } from "../status";

const labelIn = (labels: Record<string, string>, key: string) => labels[key] ?? key;

type SettingsForm = Record<Exclude<keyof WorkshopSettings, "id" | "updatedAt" | "quotationValidityDays">, string> & { quotationValidityDays: string };

const FIELDS: { key: keyof SettingsForm; label: string; textarea?: boolean }[] = [
  { key: "companyName", label: L.fields.companyName },
  { key: "companyEmail", label: L.fields.companyEmail },
  { key: "companyPhone", label: L.fields.companyPhone },
  { key: "companyTaxId", label: L.fields.companyTaxId },
  { key: "companyAddress", label: L.fields.companyAddress, textarea: true },
  { key: "currency", label: L.fields.currency },
  { key: "defaultMarginPct", label: L.fields.defaultMarginPct },
  { key: "defaultTaxRate", label: L.fields.defaultTaxRate },
  { key: "laborHourlyRate", label: L.fields.laborHourlyRate },
  { key: "laborMinutesPerPart", label: L.fields.laborMinutesPerPart },
  { key: "laborMinutesPerCabinet", label: L.fields.laborMinutesPerCabinet },
  { key: "installationPerCabinet", label: L.fields.installationPerCabinet },
  { key: "installationPerCountertop", label: L.fields.installationPerCountertop },
  { key: "transportCost", label: L.fields.transportCost },
  { key: "quotationValidityDays", label: L.fields.quotationValidityDays },
  { key: "quotationTerms", label: L.fields.quotationTerms, textarea: true },
];

/** `auto`: automatic pricing is on, so its seven fields are shown too. */
export function WorkshopSettingsForm({ settings, auto }: { settings: WorkshopSettings; auto: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const [form, setForm] = useState<SettingsForm>(() => {
    const entries = FIELDS.map(({ key }) => [key, settings[key] === null || settings[key] === undefined ? "" : String(settings[key])]);
    return Object.fromEntries(entries) as SettingsForm;
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveWorkshopSettings(form);
      setMessage(result.ok ? { error: false, text: L.saved } : { error: true, text: result.error });
      if (result.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.filter(({ key }) => auto || !(key in AUTO_PRICING_FIELDS)).map(({ key, label, textarea }) => (
          <div key={key} className={textarea ? "sm:col-span-2" : undefined}>
            <Field label={label}>
              {textarea ? (
                <Textarea value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} className={cn(FIELD, "h-auto min-h-20 py-2.5")} />
              ) : (
                <Input value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} className={FIELD} />
              )}
            </Field>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={designButton("primary", "gap-1.5")}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
          {L.save}
        </button>
        {message && (
          <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}

/** Supplier price list: one cost per catalog item and purchase unit. Empty cost removes the price. */
export function PriceList({ rows, currency }: { rows: CatalogPriceRow[]; currency: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{L.empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs font-semibold text-muted-foreground uppercase">
          <tr>
            <th className="py-2 pr-2">{L.columns.item}</th>
            <th className="pr-2">{L.columns.category}</th>
            <th className="pr-2">{L.columns.size}</th>
            <th className="pr-2">{L.columns.unit}</th>
            <th className="pr-2 text-right">{L.columns.cost(currency)}</th>
            <th className="pr-2">{L.columns.supplier}</th>
            <th className="pr-2">{L.columns.state}</th>
            <th>
              <span className="sr-only">{L.save}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.flatMap((row) =>
            row.units.map((unit) => {
              const price = row.prices.find((p) => p.unit === unit);
              return <PriceRow key={`${row.kind}:${row.itemId}:${unit}`} row={row} unit={unit} price={price} currency={currency} />;
            }),
          )}
        </tbody>
      </table>
    </div>
  );
}

function PriceRow({ row, unit, price, currency }: { row: CatalogPriceRow; unit: string; price?: CatalogPriceRow["prices"][number]; currency: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cost, setCost] = useState(price?.unitCost ?? "");
  const [supplier, setSupplier] = useState(price?.supplier ?? "");
  const [error, setError] = useState<string>();
  const dirty = cost !== (price?.unitCost ?? "") || supplier !== (price?.supplier ?? "");

  const save = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await saveCatalogPrice({
        materialId: row.kind === "material" ? row.itemId : null,
        hardwareId: row.kind === "hardware" ? row.itemId : null,
        unit,
        unitCost: cost,
        currency: price?.currency ?? currency,
        supplier,
      });
      if (!result.ok) setError(result.error);
      else router.refresh();
    });

  return (
    <tr className="border-t">
      <td className="py-1.5 pr-2">
        <span className="font-semibold" title={row.itemId}>{row.name}</span>
      </td>
      <td className="pr-2">{labelIn(CATEGORY_LABELS, row.category)}</td>
      <td className="pr-2 whitespace-nowrap text-muted-foreground">{row.size ?? "—"}</td>
      <td className="pr-2">{labelIn(UNIT_LABELS, unit)}</td>
      <td className="w-32 pr-2">
        <Input className="text-right" inputMode="decimal" aria-label={L.costOf(row.name, labelIn(UNIT_LABELS, unit))} placeholder="…" value={cost} onChange={(e) => setCost(e.target.value)} />
        {price && price.currency !== currency && <p className="text-xs text-attention-foreground">{price.currency}</p>}
      </td>
      <td className="w-36 pr-2">
        <Input aria-label={L.supplierOf(row.name)} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
      </td>
      <td className="pr-2">
        <Chip tone={price ? "success" : "attention"}>{price ? L.ready : L.noPrice}</Chip>
      </td>
      <td>
        <Button size="sm" variant="outline" disabled={!dirty || pending} onClick={save}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : L.save}
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </td>
    </tr>
  );
}
