"use client";

import { useRouter } from "next/navigation";

import { FilterSelect } from "@/components/layout/filter-select";
import { Label } from "@/components/ui/label";

export function ProjectPicker({ projects, value }: { projects: { id: string; label: string }[]; value: string }) {
  const router = useRouter();
  return (
    <div className="space-y-1">
      <Label>Projekti i miratuar</Label>
      <FilterSelect
        label="Projekti i miratuar"
        items={[{ value: "", label: projects.length ? "Zgjidh një projekt" : "Nuk ka projekte të miratuara" }, ...projects.map((p) => ({ value: p.id, label: p.label }))]}
        value={value}
        className="w-full sm:w-96"
        onChange={(id) => router.replace(id ? `/production/new?project=${id}` : "/production/new")}
      />
    </div>
  );
}
