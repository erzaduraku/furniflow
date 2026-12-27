"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { generateManufacturingSnapshot } from "../actions/manufacturing-actions";
import { MANUFACTURING_LABELS } from "../labels";
import type { ManufacturingSettingsInput } from "../schemas";

const FIELDS: { key: keyof ManufacturingSettingsInput; label: string; max: number }[] = [
  { key: "kerfMm", label: "Trashësia e sharrës (mm)", max: 20 },
  { key: "trimMm", label: "Prerja e buzëve për anë (mm)", max: 100 },
  { key: "edgeBandingAllowanceMm", label: "Shtesa e kantimit për buzë (mm)", max: 200 },
];

/** Intentional (re)generation: always creates a new snapshot; earlier ones are kept. */
export function RegeneratePanel({ projectId, defaults, hasSnapshot }: { projectId: string; defaults: ManufacturingSettingsInput; hasSnapshot: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState(defaults);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await generateManufacturingSnapshot(projectId, values);
          if (!res.ok) setError(res.error);
          else router.replace(`/projects/${projectId}/manufacturing`);
        });
      }}
    >
      {FIELDS.map((f) => (
        <div key={f.key} className="grid gap-1">
          <Label htmlFor={f.key} className="text-xs">
            {f.label}
          </Label>
          <Input
            id={f.key}
            type="number"
            min={0}
            max={f.max}
            step={0.5}
            className="w-28"
            value={values[f.key]}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.valueAsNumber }))}
            required
          />
        </div>
      ))}
      <Button type="submit" disabled={pending}>
        {pending ? "Po llogaritet…" : hasSnapshot ? MANUFACTURING_LABELS.regenerate : "Krijo të dhënat e prodhimit"}
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
