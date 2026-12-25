"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { changeProductionStatus } from "@/features/production/actions/production-actions";
import type { ProductionStage } from "@/features/production/status";

import { BOARD_LABELS as L } from "../labels";

/** Moves a card one stage; the database records the time and the user. The last stage is final, so it asks first. */
export function MoveButton({ orderId, updatedAt, next, order }: { orderId: string; updatedAt: string; next: ProductionStage; order: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const move = () =>
    startTransition(async () => {
      const result = await changeProductionStatus(orderId, updatedAt, next);
      setFailed(!result.ok);
      setConfirming(false);
      if (result.ok) router.refresh();
    });
  return (
    <div className="relative z-10">
      <button type="button" onClick={() => (next === "completed" ? setConfirming(true) : move())} disabled={pending} aria-label={`${order}: ${L.next}`} className="min-h-11 w-full text-left text-[13px] font-semibold text-primary hover:underline disabled:opacity-50">
        {L.next}
      </button>
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          {L.failed}
        </p>
      )}
      <AlertDialog open={confirming} onOpenChange={(open) => !pending && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{L.finishTitle}</AlertDialogTitle>
            <AlertDialogDescription>{L.finishText(order)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{L.cancel}</AlertDialogCancel>
            <Button disabled={pending} onClick={move}>
              {L.finish}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
