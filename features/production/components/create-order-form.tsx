"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { createProductionOrder } from "../actions/production-actions";
import { FORM_LABELS as F } from "../labels";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "../status";

type Props = {
  projectId: string;
  assignees: { id: string; name: string }[];
  quotations: { id: string; label: string }[];
  /** The pre-production check is not complete, so the database would refuse the order. */
  blocked: boolean;
};

const NONE = "__none__";

export function CreateOrderForm({ projectId, assignees, quotations, blocked }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [form, setForm] = useState({ quotationId: quotations[0]?.id ?? "", priority: "normal" as Priority, plannedStartDate: "", plannedCompletionDate: "", assignedTo: "", notes: "" });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await createProductionOrder({ ...form, projectId });
      if (!result.ok) setError(result.error);
      else router.push(`/production/${result.id}`);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>Oferta e pranuar</Label>
          <FilterSelect
            label="Oferta e pranuar"
            items={[{ value: NONE, label: "Pa ofertë" }, ...quotations.map((q) => ({ value: q.id, label: q.label }))]}
            value={form.quotationId || NONE}
            className="w-full"
            onChange={(v) => setForm((f) => ({ ...f, quotationId: v === NONE ? "" : v }))}
          />
        </div>
        <div className="space-y-1">
          <Label>{F.priority}</Label>
          <FilterSelect label={F.priority} items={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} value={form.priority} className="w-full" onChange={(v) => v && setForm((f) => ({ ...f, priority: v as Priority }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="po-start">{F.plannedStart}</Label>
          <Input id="po-start" type="date" value={form.plannedStartDate} onChange={(e) => setForm((f) => ({ ...f, plannedStartDate: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="po-end">{F.plannedCompletion}</Label>
          <Input id="po-end" type="date" value={form.plannedCompletionDate} onChange={(e) => setForm((f) => ({ ...f, plannedCompletionDate: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label>{F.responsible}</Label>
          <FilterSelect
            label={F.responsible}
            items={[{ value: NONE, label: F.unassigned }, ...assignees.map((a) => ({ value: a.id, label: a.name }))]}
            value={form.assignedTo || NONE}
            className="w-full"
            onChange={(v) => setForm((f) => ({ ...f, assignedTo: v === NONE ? "" : v }))}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="po-notes">{F.notes}</Label>
        <Textarea id="po-notes" maxLength={5000} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
      </div>
      <Button type="submit" disabled={pending || blocked}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        Krijo porosinë e prodhimit
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
