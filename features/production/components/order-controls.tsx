"use client";

import { Loader2, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { changeProductionStatus, updateProductionOrder } from "../actions/production-actions";
import { FORM_LABELS as F } from "../labels";
import { PRIORITIES, PRIORITY_LABELS, PRODUCTION_STAGES, PRODUCTION_STATUS_LABELS, productionStatusOptions, type Priority, type ProductionStatus } from "../status";

/** Moves the order to the next/previous stage or cancels it. */
export function StageControl({ orderId, status, updatedAt }: { orderId: string; status: ProductionStatus; updatedAt: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const options = productionStatusOptions(status);
  const index = PRODUCTION_STAGES.indexOf(status as (typeof PRODUCTION_STAGES)[number]);

  const apply = (to: ProductionStatus) => {
    setError(undefined);
    startTransition(async () => {
      const result = await changeProductionStatus(orderId, updatedAt, to);
      if (!result.ok) setError(result.error);
      else router.refresh();
      setConfirmCancel(false);
    });
  };

  if (options.length === 0) return null;
  const next = options.find((o) => PRODUCTION_STAGES.indexOf(o as (typeof PRODUCTION_STAGES)[number]) === index + 1);
  const back = options.find((o) => PRODUCTION_STAGES.indexOf(o as (typeof PRODUCTION_STAGES)[number]) === index - 1);

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {next && (
          <Button size="sm" disabled={pending} onClick={() => apply(next)}>
            Kalo te: {PRODUCTION_STATUS_LABELS[next]}
          </Button>
        )}
        {back && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => apply(back)}>
            Ktheje te: {PRODUCTION_STATUS_LABELS[back]}
          </Button>
        )}
        {options.includes("cancelled") && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmCancel(true)}>
            Anulo porosinë
          </Button>
        )}
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label={F.saving} />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <AlertDialog open={confirmCancel} onOpenChange={(open) => !pending && setConfirmCancel(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ta anulosh këtë porosi prodhimi?</AlertDialogTitle>
            <AlertDialogDescription>Porosia e anuluar nuk mund të hapet përsëri. Detyrat dhe historia ruhen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Mbaje porosinë</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={() => apply("cancelled")}>
              Anulo porosinë
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type OrderFields = { priority: Priority; plannedStartDate: string; plannedCompletionDate: string; assignedTo: string; notes: string };
const NONE = "__none__";

export function OrderDetailsForm({ orderId, updatedAt, initial, assignees }: { orderId: string; updatedAt: string; initial: OrderFields; assignees: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [form, setForm] = useState(initial);

  if (!open)
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil aria-hidden /> Ndrysho porosinë
      </Button>
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await updateProductionOrder(orderId, updatedAt, form);
      if (!result.ok) return setError(result.error);
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>{F.priority}</Label>
          <FilterSelect label={F.priority} className="w-full" items={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} value={form.priority} onChange={(v) => v && setForm((f) => ({ ...f, priority: v as Priority }))} />
        </div>
        <div className="space-y-1">
          <Label>{F.responsible}</Label>
          <FilterSelect
            label={F.responsible}
            className="w-full"
            items={[{ value: NONE, label: F.unassigned }, ...assignees.map((a) => ({ value: a.id, label: a.name }))]}
            value={form.assignedTo || NONE}
            onChange={(v) => setForm((f) => ({ ...f, assignedTo: v === NONE ? "" : v }))}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="o-start">{F.plannedStart}</Label>
          <Input id="o-start" type="date" value={form.plannedStartDate} onChange={(e) => setForm((f) => ({ ...f, plannedStartDate: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="o-end">{F.plannedCompletion}</Label>
          <Input id="o-end" type="date" value={form.plannedCompletionDate} onChange={(e) => setForm((f) => ({ ...f, plannedCompletionDate: e.target.value }))} />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="o-notes">{F.notes}</Label>
        <Textarea id="o-notes" maxLength={5000} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />} {F.save}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {F.cancel}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
