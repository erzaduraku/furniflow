"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { designButton } from "@/components/layout/design";
import { Input } from "@/components/ui/input";
import { saveWorkshopRates } from "@/features/quotations/actions/pricing-actions";
import { PRICING_LABELS } from "@/features/quotations/labels";
import type { WorkshopSettings } from "@/features/quotations/queries/quotation-queries";

import { SETTINGS_LABELS as L } from "../labels";

const FIELDS = [
  { key: "defaultMarginPct", label: L.margin, unit: () => "%" },
  { key: "laborHourlyRate", label: L.labor, unit: (currency: string) => currency },
  { key: "installationPerCabinet", label: L.installation, unit: (currency: string) => currency },
] as const;

/** The three everyday rates, saved without touching the other settings. */
export function StandardRatesForm({ settings }: { settings: WorkshopSettings }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const [form, setForm] = useState({
    defaultMarginPct: settings.defaultMarginPct ?? "",
    laborHourlyRate: settings.laborHourlyRate ?? "",
    installationPerCabinet: settings.installationPerCabinet ?? "",
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveWorkshopRates(form);
      setMessage(result.ok ? { error: false, text: PRICING_LABELS.saved } : { error: true, text: result.error });
      if (result.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {FIELDS.map(({ key, label, unit }) => (
        <div key={key}>
          <label htmlFor={`rate-${key}`} className="mb-1.5 block text-[13px] font-semibold text-ink-2">
            {label} · {unit(settings.currency)}
          </label>
          <Input
            id={`rate-${key}`}
            inputMode="decimal"
            value={form[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
            className="h-11.5 bg-card px-3 text-[15px] md:text-[15px]"
          />
        </div>
      ))}
      <button type="submit" disabled={pending} className={designButton("secondary", "w-full")}>
        {PRICING_LABELS.save}
      </button>
      {message && (
        <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
