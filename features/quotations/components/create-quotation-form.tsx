"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { createQuotation } from "../actions/quotation-actions";
import { LIST_LABELS as L } from "../labels";

type Props = {
  projects: { id: string; label: string }[];
  projectId: string;
  auto: boolean;
};

export function CreateQuotationForm({ projects, projectId, auto }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  const create = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await createQuotation(projectId, true);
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
          onChange={(id) => router.replace(id ? `/quotations/new?pick=${id}` : "/quotations/new")}
        />
      </div>

      {projectId && (
        <>
          <p className="text-sm text-muted-foreground">{auto ? L.includeAuto : L.include}</p>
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
