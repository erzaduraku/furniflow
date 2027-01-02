"use client";

import { Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { designButton } from "@/components/layout/design";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FIELD } from "@/features/settings/components/settings-cards";
import { cn } from "@/lib/utils";

import { saveWorkshopSettings } from "../actions/pricing-actions";
import { PRICING_LABELS as L } from "../labels";
import type { WorkshopSettings } from "../queries/quotation-queries";


type SettingsForm = Record<Exclude<keyof WorkshopSettings, "id" | "updatedAt" | "quotationValidityDays">, string> & { quotationValidityDays: string };

const FIELDS: { key: keyof SettingsForm; label: string; textarea?: boolean }[] = [
  { key: "companyName", label: L.fields.companyName },
  { key: "companyEmail", label: L.fields.companyEmail },
  { key: "companyPhone", label: L.fields.companyPhone },
  { key: "companyTaxId", label: L.fields.companyTaxId },
  { key: "companyAddress", label: L.fields.companyAddress, textarea: true },
  { key: "currency", label: L.fields.currency },
  { key: "quotationValidityDays", label: L.fields.quotationValidityDays },
  { key: "quotationTerms", label: L.fields.quotationTerms, textarea: true },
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
      setMessage(result.ok ? { error: false, text: L.saved } : { error: true, text: result.error });
      if (result.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(({ key, label, textarea }) => (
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
