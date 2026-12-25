"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { overridePreproduction } from "../actions/preproduction-actions";
import { changeProductionStatus } from "../actions/production-actions";
import { PREPRODUCTION_LABELS as L } from "../labels";
import { CHECK_ITEMS } from "../preproduction";

type Props = {
  projectId: string;
  /** The order that has not started yet, the started one, or none. */
  order: { id: string; status: string; updatedAt: string } | null;
  canStart: boolean;
  canOverride: boolean;
  overrideNote: string | null;
};

const MAIN = "h-[52px] w-full rounded-xl text-base";

export function SendToWorkshop({ projectId, order, canStart, canOverride, overrideNote }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [overriding, setOverriding] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const started = order !== null && order.status !== "design_approved";

  const send = () =>
    startTransition(async () => {
      if (!order) return;
      setError(undefined);
      const result = await changeProductionStatus(order.id, order.updatedAt, "materials_preparation");
      if (!result.ok) return setError(L.submitFailed);
      router.push(`/production/${order.id}`);
    });

  const override = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await overridePreproduction(projectId, reason);
      if (!result.ok) return setError(result.error);
      setOverriding(false);
      router.refresh();
    });

  return (
    <section className="space-y-3 rounded-[14px] border bg-card p-5">
      {started ? (
        <>
          <p className="text-sm text-muted-foreground">{L.alreadyStarted}</p>
          <Link href={`/production/${order.id}`} className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-input text-[15px] font-medium hover:bg-muted">
            {L.openOrder}
          </Link>
        </>
      ) : order === null && canStart ? (
        <Link href={`/production/new?project=${projectId}`} className="inline-flex h-[52px] w-full items-center justify-center rounded-xl bg-primary text-base font-medium text-primary-foreground">
          {L.createOrder}
        </Link>
      ) : (
        <Button className={MAIN} disabled={!canStart || !order || pending} onClick={send}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {L.submit}
        </Button>
      )}
      {!started && <p className="text-[13px] text-muted-foreground">{L.submitHint(CHECK_ITEMS.length)}</p>}
      {overrideNote && <p className="text-[13px] text-attention-foreground">{overrideNote}</p>}
      {!started && !canStart && canOverride && !overriding && (
        <Button variant="ghost" className="h-11" onClick={() => setOverriding(true)}>
          {L.override}
        </Button>
      )}
      {overriding && (
        <div className="space-y-2">
          <Textarea aria-label={L.overrideReason} placeholder={L.overrideReason} maxLength={1000} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-2">
            <Button className="h-11 rounded-xl" disabled={pending || !reason.trim()} onClick={override}>
              {L.override}
            </Button>
            <Button variant="ghost" className="h-11" disabled={pending} onClick={() => setOverriding(false)}>
              {L.cancel}
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
