"use client";

import { Loader2, Plus } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CABINET_TYPES, CATEGORY_LIMITS, type CabinetTypeId } from "@/engines/cabinet";

import { createFurnitureItem } from "../actions/furniture-actions";
import { SelectField } from "./config-fields";

const TYPE_ITEMS = CABINET_TYPES.map((t) => ({ value: t.id, label: `${CATEGORY_LIMITS[t.category].label}: ${t.label}` }));

export function CreateCabinetForm({ projectId }: { projectId: string }) {
  const [type, setType] = useState<CabinetTypeId>("base_double_door");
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
          const result = await createFurnitureItem(projectId, { name, type });
          setError(result?.error);
          setFieldErrors(result?.fieldErrors ?? {});
        });
      }}
    >
      <SelectField id="cabinet-type" label="Cabinet type" value={type} items={TYPE_ITEMS} onChange={setType} disabled={pending} />
      <div className="grid gap-1">
        <Label htmlFor="cabinet-new-name" className="text-xs">
          Name
        </Label>
        <Input id="cabinet-new-name" value={name} maxLength={120} placeholder="e.g. Sink run left" onChange={(e) => setName(e.target.value)} aria-invalid={!!fieldErrors.name} className="h-8" />
        {fieldErrors.name && <p className="text-xs text-destructive">{fieldErrors.name}</p>}
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />} Create cabinet
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-3">
          {error}
        </p>
      )}
    </form>
  );
}
