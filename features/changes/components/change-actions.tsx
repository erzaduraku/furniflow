"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { publishDesignReview } from "@/features/portal/actions/client-management-actions";
import { STAFF_PORTAL } from "@/features/portal/labels";
import { useWalkinFilm } from "@/features/walkin/components/create-film-button";

import { restoreApprovedVersion } from "../actions";
import { CHANGE_LABELS as L } from "../labels";

type Props = { projectId: string; approvedNumber: number; awaiting: boolean; blocked: boolean; message: string; quotationId: string | null };

export function ChangeActions({ projectId, approvedNumber, awaiting, blocked, message, quotationId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const film = useWalkinFilm(projectId);

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, failed?: string, then?: () => unknown) =>
    startTransition(async () => {
      setError(undefined);
      const result = await action();
      setConfirming(false);
      if (!result.ok) return setError(result.error === STAFF_PORTAL.errors.noCabinets ? result.error : (failed ?? result.error));
      router.refresh();
      then?.();
    });

  return (
    <>
      <Button className="h-12 w-full rounded-lg text-[15px]" disabled={pending || awaiting || blocked || film.busy} onClick={() => run(() => publishDesignReview({ projectId, quotationId, message }), L.errors.send, film.start)}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {L.send}
      </Button>
      {film.view}
      <Button variant="outline" className="h-[46px] w-full rounded-lg bg-card text-[15px]" disabled={pending || film.busy} onClick={() => setConfirming(true)}>
        {L.revert(approvedNumber)}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <AlertDialog open={confirming} onOpenChange={(open) => !pending && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{L.revertTitle(approvedNumber)}</AlertDialogTitle>
            <AlertDialogDescription>{L.revertBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{L.cancel}</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={() => run(() => restoreApprovedVersion(projectId))}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {L.revert(approvedNumber)}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
