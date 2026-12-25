"use client";

import { Archive, ArchiveRestore, Copy, GitBranchPlus, Loader2, Share2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";

import {
  changeQuotationStatus,
  createQuotationRevision,
  duplicateQuotation,
  setQuotationArchived,
  setQuotationShared,
} from "../actions/quotation-actions";
import { ACTION_LABELS as L } from "../labels";
import { CLIENT_VISIBLE_STATUSES, QUOTATION_STATUS_LABELS, QUOTATION_TRANSITIONS, type QuotationStatus } from "../status";

type Props = {
  id: string;
  status: QuotationStatus;
  updatedAt: string;
  isLatest: boolean;
  archived: boolean;
  shared: boolean;
};

const DESTRUCTIVE = new Set<QuotationStatus>(["cancelled", "rejected", "expired"]);

export function QuotationActionsBar({ id, status, updatedAt, isLatest, archived, shared }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<QuotationStatus | null>(null);
  const [revising, setRevising] = useState(false);
  const [reason, setReason] = useState("");

  const run = (action: () => Promise<{ ok: boolean; error?: string; id?: string }>, goTo?: (id: string) => string) => {
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
      else if (goTo && result.id) router.push(goTo(result.id));
      else router.refresh();
      setConfirm(null);
      setRevising(false);
    });
  };

  // A draft is sent from the totals card ("Dërgoja klientit"), which also shares it with the client.
  const transitions = isLatest && !archived ? QUOTATION_TRANSITIONS[status].filter((to) => !(status === "draft" && to === "sent")) : [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {transitions.map((to) => (
          <Button
            key={to}
            size="sm"
            variant={DESTRUCTIVE.has(to) ? "outline" : to === "accepted" || to === "sent" ? "default" : "secondary"}
            disabled={pending}
            onClick={() => (DESTRUCTIVE.has(to) || to === "sent" ? setConfirm(to) : run(() => changeQuotationStatus(id, updatedAt, to)))}
          >
            {to === "pending_approval" ? L.requestApproval : to === "draft" ? L.backToDraft : to === "sent" ? (status === "pending_approval" ? L.approveAndSend : L.markSent) : L.mark(QUOTATION_STATUS_LABELS[to])}
          </Button>
        ))}
        {isLatest && status !== "draft" && !archived && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => setRevising(true)}>
            <GitBranchPlus aria-hidden /> {L.newVersion}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => duplicateQuotation(id), (newId) => `/quotations/${newId}`)}>
          <Copy aria-hidden /> {L.duplicate}
        </Button>
        {CLIENT_VISIBLE_STATUSES.includes(status) && !archived && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setQuotationShared(id, !shared))}>
            <Share2 aria-hidden /> {shared ? L.unshare : L.share}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setQuotationArchived(id, !archived))}>
          {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />} {archived ? L.restore : L.archive}
        </Button>
        {pending && <Loader2 className="size-4 animate-spin self-center text-muted-foreground" aria-label={L.working} />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !pending && !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "sent" ? L.confirmSentTitle : L.confirmStatusTitle(confirm ? QUOTATION_STATUS_LABELS[confirm] : "")}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "sent"
                ? L.confirmSentBody
                : L.confirmFinalBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{L.keepStatus}</AlertDialogCancel>
            <Button variant={confirm === "sent" ? "default" : "destructive"} disabled={pending} onClick={() => confirm && run(() => changeQuotationStatus(id, updatedAt, confirm))}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {L.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={revising} onOpenChange={(open) => !pending && setRevising(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{L.revisionTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {L.revisionBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea aria-label={L.revisionReason} placeholder={L.revisionPlaceholder} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{L.cancel}</AlertDialogCancel>
            <Button disabled={pending} onClick={() => run(() => createQuotationRevision(id, reason), (newId) => `/quotations/${newId}`)}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {L.createVersion}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
