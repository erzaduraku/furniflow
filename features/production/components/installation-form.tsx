"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { scheduleInstallation } from "../actions/production-actions";
import { FORM_LABELS as F } from "../labels";
import type { Installation } from "../queries/production-queries";
import { INSTALLATION_STATUS_LABELS, INSTALLATION_STATUSES, type InstallationStatus } from "../status";

type Props = {
  orderId: string;
  installation: Installation | null;
  defaults: { address: string; contactName: string; contactPhone: string; contactEmail: string };
  assignees: { id: string; name: string }[];
};

/** ISO timestamp → value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function InstallationForm({ orderId, installation, defaults, assignees }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const [form, setForm] = useState({
    plannedStart: toLocalInput(installation?.planned_start),
    plannedEnd: toLocalInput(installation?.planned_end),
    address: installation?.address ?? defaults.address,
    contactName: installation?.contact_name ?? defaults.contactName,
    contactPhone: installation?.contact_phone ?? defaults.contactPhone,
    contactEmail: installation?.contact_email ?? defaults.contactEmail,
    status: (installation?.status ?? "planned") as InstallationStatus,
    notes: installation?.notes ?? "",
    team: installation?.team.map((t) => t.user_id) ?? [],
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(undefined);
    if (!form.plannedStart || !form.plannedEnd) return setMessage({ error: true, text: "Cakto fillimin dhe mbarimin e montimit." });
    startTransition(async () => {
      const result = await scheduleInstallation(orderId, {
        ...form,
        // Local wall-clock time → absolute timestamp with offset.
        plannedStart: new Date(form.plannedStart).toISOString(),
        plannedEnd: new Date(form.plannedEnd).toISOString(),
      });
      setMessage(result.ok ? { error: false, text: "Montimi u ruajt." } : { error: true, text: result.error });
      if (result.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="i-start">Fillimi</Label>
          <Input id="i-start" type="datetime-local" value={form.plannedStart} onChange={(e) => set("plannedStart", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="i-end">Mbarimi</Label>
          <Input id="i-end" type="datetime-local" value={form.plannedEnd} onChange={(e) => set("plannedEnd", e.target.value)} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="i-address">Adresa e montimit</Label>
          <Input id="i-address" required maxLength={1000} value={form.address} onChange={(e) => set("address", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="i-contact">Personi i kontaktit</Label>
          <Input id="i-contact" maxLength={200} value={form.contactName} onChange={(e) => set("contactName", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="i-phone">Telefoni i kontaktit</Label>
          <Input id="i-phone" maxLength={50} value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="i-email">Emaili i kontaktit</Label>
          <Input id="i-email" type="email" value={form.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Statusi</Label>
          <FilterSelect label="Statusi i montimit" className="w-full" items={INSTALLATION_STATUSES.map((s) => ({ value: s, label: INSTALLATION_STATUS_LABELS[s] }))} value={form.status} onChange={(v) => v && set("status", v as InstallationStatus)} />
        </div>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Ekipi i montimit</legend>
        {assignees.length === 0 && <p className="text-sm text-muted-foreground">Asnjë punëtor nuk ka qasje në këtë projekt.</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {assignees.map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={form.team.includes(a.id)} onChange={(e) => set("team", e.target.checked ? [...form.team, a.id] : form.team.filter((id) => id !== a.id))} />
              {a.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1">
        <Label htmlFor="i-notes">{F.notes}</Label>
        <Textarea id="i-notes" maxLength={5000} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {installation ? "Ruaj montimin" : "Cakto montimin"}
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
