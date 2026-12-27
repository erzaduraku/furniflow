"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { createQuotation } from "../actions/quotation-actions";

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
        <Label>Projekti</Label>
        <FilterSelect
          label="Projekti"
          items={[{ value: "", label: "Zgjidh një projekt" }, ...projects.map((p) => ({ value: p.id, label: p.label }))]}
          value={projectId}
          className="w-full sm:w-96"
          onChange={(id) => router.replace(id ? `/quotations/new?project=${id}` : "/quotations/new")}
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
              {auto ? "Krijo rreshtat nga të dhënat e prodhimit (pllaka, kantim, hekurishte, punë, montim, transport)" : "Merr listën e asaj që përfshihet nga të dhënat e prodhimit (pa çmime)"}
              {manufacturingProblem && <span className="block text-amber-700">{manufacturingProblem} Mund të fillosh me rreshta manualë.</span>}
            </span>
          </label>
          <Button onClick={create} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            Krijo draftin e ofertës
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
