"use client";

import { Archive, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { archiveCustomer } from "../actions/customer-actions";

export function ArchiveCustomerButton({ customerId, name }: { customerId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const onConfirm = () => {
    startTransition(async () => {
      // Redirects to the list on success.
      const result = await archiveCustomer(customerId);
      setError(result.error);
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (next) setError(undefined);
      }}
    >
      <AlertDialogTrigger render={<Button variant="outline" />}>
        <Archive aria-hidden />
        Arkivo
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Arkivo {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Klienti nuk duket më në listën e klientëve. Projektet dhe historiku ruhen.
            Klientët me projekte të hapura nuk mund të arkivohen.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Anulo</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            Arkivo klientin
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
