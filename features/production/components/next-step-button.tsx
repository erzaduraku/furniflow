"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { changeProductionStatus } from "../actions/production-actions";
import { ORDER_LABELS as L } from "../labels";
import type { ProductionStage } from "../status";

export function NextStepButton({ orderId, updatedAt, next, disabled }: { orderId: string; updatedAt: string; next: ProductionStage; disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  const advance = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await changeProductionStatus(orderId, updatedAt, next);
      if (!result.ok) return setError(L.nextFailed);
      router.refresh();
    });

  return (
    <div className="flex flex-col items-end gap-1">
      <Button className="h-[46px] rounded-lg text-[15px]" disabled={disabled || pending} onClick={advance}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {L.next}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
