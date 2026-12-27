"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { changeProjectStatus } from "../actions/project-actions";
import { STATUS_LABELS, statusOptions, type ProjectStatus } from "../status";

type Props = { projectId: string; status: string; updatedAt: string };

/** Moves the project to an allowed next status. Cancelling asks for confirmation. */
export function ProjectStatusControl({ projectId, status, updatedAt }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const options = statusOptions(status);
  const items = options.map((value) => ({ value, label: STATUS_LABELS[value] }));

  const apply = (next: ProjectStatus) => {
    setError(undefined);
    startTransition(async () => {
      const result = await changeProjectStatus(projectId, updatedAt, next);
      if (result.error) setError(result.error);
      else router.refresh();
      setConfirmCancel(false);
    });
  };

  if (options.length <= 1) return null;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Select
          items={items}
          value={status}
          disabled={pending}
          onValueChange={(value) => {
            if (!value || value === status) return;
            if (value === "cancelled") setConfirmCancel(true);
            else apply(value as ProjectStatus);
          }}
        >
          <SelectTrigger className="w-60" aria-label="Ndrysho statusin e projektit">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Po ruhet" />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <AlertDialog open={confirmCancel} onOpenChange={(open) => !pending && setConfirmCancel(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ta anulosh këtë projekt?</AlertDialogTitle>
            <AlertDialogDescription>
              Statusi i projektit bëhet “Anuluar”. Më vonë mund ta rihapësh si “E re”; të dhënat dhe historiku ruhen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Mos e ndrysho</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={() => apply("cancelled")}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Anulo projektin
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
