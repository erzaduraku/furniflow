"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { createQuotation } from "../actions/quotation-actions";
import { LIST_LABELS as L } from "../labels";
import { newQuotationHref } from "../offer-href";

type Props = {
  projects: { id: string; label: string }[];
  projectId: string;
  /** Null = manufacturing data usable for generated items; otherwise why not. */
  manufacturingProblem: string | null;
  auto: boolean;
};

export function CreateQuotationForm({ projects, projectId, manufacturingProblem, auto }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [fromManufacturing, setFromManufacturing] = useState(manufacturingProblem === null);

  const create = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await createQuotation(projectId, fromManufacturing);
      if (!result.ok) setError(result.error);
      else router.push(`/quotations/${result.id}`);
    });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label>{L.project}</Label>
        <FilterSelect
          label={L.project}
          items={[{ value: "", label: L.chooseProject }, ...projects.map((p) => ({ value: p.id, label: p.label }))]}
          value={projectId}
          className="w-full sm:w-96"
          onChange={(id) => router.replace(id ? newQuotationHref(id) : "/quotations/new")}
        />
      </div>

      {projectId && (
        <>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={fromManufacturing}
              disabled={manufacturingProblem !== null}
              onChange={(e) => setFromManufacturing(e.target.checked)}
            />
            <span>
              {auto ? L.includeAuto : L.include}
              {manufacturingProblem && <span className="block text-amber-700">{manufacturingProblem} {L.manualPossible}</span>}
            </span>
          </label>
          <Button onClick={create} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {L.create}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
