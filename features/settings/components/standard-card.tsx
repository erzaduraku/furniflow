"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { designButton, Hint } from "@/components/layout/design";
import { Input } from "@/components/ui/input";
import { WORKSHOP_EDGE_BANDING } from "@/engines/cabinet/materials";
import { LEG_RANGE_MM } from "@/lib/kitchen/leg-limits";

import { saveWorkshopStandard } from "../actions";
import { SETTINGS_LABELS } from "../labels";
import { isEdging } from "../materials";
import type { SettingsMaterial, WorkshopStandard } from "../queries";
import { FIELD, Field, SettingsCard } from "./settings-cards";

const L = SETTINGS_LABELS.standard;

/** "Standardi i punëtorisë": the edging and the legs of every new cabinet. */
export function StandardCard({ standard, materials, auto }: { standard: WorkshopStandard; materials: SettingsMaterial[]; auto: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const edgings = materials.filter(isEdging);
  const [edging, setEdging] = useState(standard.edgeBandingId ?? WORKSHOP_EDGE_BANDING);
  const [legs, setLegs] = useState(String(standard.legHeightMm));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveWorkshopStandard({ edgeBandingId: edging, legHeightMm: Number(legs) });
      setMessage(result.ok ? { error: false, text: L.saved } : { error: true, text: result.error });
      if (result.ok) router.refresh();
    });
  };

  return (
    <SettingsCard title={L.title} hint={L.summary(standard.legHeightMm)}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={L.edging}>
          <select required value={edging} onChange={(e) => setEdging(e.target.value)} className={`${FIELD} w-full border`}>
            {!edgings.some((m) => m.id === edging) && <option value="">{L.noEdging}</option>}
            {edgings.map((m) => (
              <option key={m.id} value={m.id}>
                {L.edgingOption(m.name)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={L.legs}>
          <span className="relative">
            <Input type="number" required min={LEG_RANGE_MM.min} max={LEG_RANGE_MM.max} step={1} value={legs} onChange={(e) => setLegs(e.target.value)} className={`${FIELD} pr-12`} />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[15px] font-normal text-muted-foreground">
              mm
            </span>
          </span>
        </Field>
        <button type="submit" disabled={pending} className={designButton("secondary", "w-full")}>
          {pending ? L.saving : L.save}
        </button>
        {message && (
          <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {message.text}
          </p>
        )}
      </form>
      <Hint>{L.onlyNew}</Hint>
      <Hint>{auto ? L.noPriceHint : L.noAutoPrice}</Hint>
    </SettingsCard>
  );
}
