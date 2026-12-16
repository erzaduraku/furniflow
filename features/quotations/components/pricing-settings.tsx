"use client";

import { Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { saveCatalogPrice, saveWorkshopSettings } from "../actions/pricing-actions";
import type { CatalogPriceRow, WorkshopSettings } from "../queries/quotation-queries";

type SettingsForm = Record<Exclude<keyof WorkshopSettings, "id" | "updatedAt" | "quotationValidityDays">, string> & { quotationValidityDays: string };

const FIELDS: { key: keyof SettingsForm; label: string; textarea?: boolean }[] = [
  { key: "companyName", label: "Company name" },
  { key: "companyEmail", label: "Email" },
  { key: "companyPhone", label: "Phone" },
  { key: "companyTaxId", label: "Tax / VAT ID" },
  { key: "companyAddress", label: "Address", textarea: true },
  { key: "currency", label: "Currency (ISO code)" },
  { key: "defaultMarginPct", label: "Default profit margin %" },
  { key: "defaultTaxRate", label: "Default tax rate % (empty = no tax)" },
  { key: "laborHourlyRate", label: "Labor rate per hour" },
  { key: "laborMinutesPerPart", label: "Labor minutes per part (cutting, banding, drilling)" },
  { key: "laborMinutesPerCabinet", label: "Labor minutes per cabinet (assembly)" },
  { key: "installationPerCabinet", label: "Installation per cabinet" },
  { key: "installationPerCountertop", label: "Installation per countertop" },
  { key: "transportCost", label: "Transport cost per job" },
  { key: "quotationValidityDays", label: "Quotation validity (days)" },
  { key: "quotationTerms", label: "Default terms and conditions", textarea: true },
];

export function WorkshopSettingsForm({ settings }: { settings: WorkshopSettings }) {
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
      setMessage(result.ok ? { error: false, text: "Saved." } : { error: true, text: result.error });
      if (result.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(({ key, label, textarea }) => (
          <div key={key} className={textarea ? "space-y-1 sm:col-span-2" : "space-y-1"}>
            <Label htmlFor={`ws-${key}`}>{label}</Label>
            {textarea ? (
              <Textarea id={`ws-${key}`} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
            ) : (
              <Input id={`ws-${key}`} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
            )}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          Save settings
        </Button>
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
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No active materials or hardware in the catalog yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="py-2 pr-2">Item</th>
            <th className="pr-2">Category</th>
            <th className="pr-2">Unit</th>
            <th className="pr-2 text-right">Cost ({currency})</th>
            <th className="pr-2">Supplier</th>
            <th className="sr-only">Save</th>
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
        {row.name} <span className="text-xs text-muted-foreground">{row.itemId}</span>
      </td>
      <td className="pr-2">{row.category}</td>
      <td className="pr-2">{unit === "m2" ? "m²" : unit}</td>
      <td className="w-32 pr-2">
        <Input className="text-right" inputMode="decimal" aria-label={`Cost per ${unit} of ${row.name}`} placeholder="No price" value={cost} onChange={(e) => setCost(e.target.value)} />
        {price && price.currency !== currency && <p className="text-xs text-amber-700">{price.currency}</p>}
      </td>
      <td className="w-48 pr-2">
        <Input aria-label={`Supplier of ${row.name}`} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
      </td>
      <td>
        <Button size="sm" variant="outline" disabled={!dirty || pending} onClick={save}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : "Save"}
        </Button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </td>
    </tr>
  );
}
