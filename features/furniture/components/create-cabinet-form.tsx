"use client";

import { Loader2, Plus } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CABINET_TYPES, WORKSHOP_PRESETS } from "@/engines/cabinet";

import { createFurnitureItem } from "../actions/furniture-actions";
import { CABINET_TYPE_LABELS, CATEGORY_LABELS } from "../labels";
import { SelectField } from "./config-fields";

const PRESET_PREFIX = "preset:";

// Workshop presets first, then the generic cabinet types.
const TYPE_ITEMS = [
  ...WORKSHOP_PRESETS.map((p) => ({ value: `${PRESET_PREFIX}${p.id}`, label: `Punëtoria: ${p.name}` })),
  ...CABINET_TYPES.map((t) => ({ value: t.id as string, label: `${CATEGORY_LABELS[t.category]}: ${CABINET_TYPE_LABELS[t.id]}` })),
];

export function CreateCabinetForm({ projectId }: { projectId: string }) {
  const [type, setType] = useState<string>("base_double_door");
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"name" | "type", string>>>({});
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createFurnitureItem(projectId, type.startsWith(PRESET_PREFIX) ? { name, preset: type.slice(PRESET_PREFIX.length) } : { name, type });
          setError(result?.error);
          setFieldErrors(result?.fieldErrors ?? {});
        });
      }}
    >
      <SelectField id="cabinet-type" label="Lloji i kutisë" value={type} items={TYPE_ITEMS} onChange={setType} disabled={pending} />
      <div className="grid gap-1">
        <Label htmlFor="cabinet-new-name" className="text-xs">
          Emri
        </Label>
        <Input id="cabinet-new-name" value={name} maxLength={120} placeholder="p.sh. Lavamani majtas" onChange={(e) => setName(e.target.value)} aria-invalid={!!fieldErrors.name} className="h-8" />
        {fieldErrors.name && <p className="text-xs text-destructive">{fieldErrors.name}</p>}
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />} Krijo kutinë
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-3">
          {error}
        </p>
      )}
    </form>
  );
}
