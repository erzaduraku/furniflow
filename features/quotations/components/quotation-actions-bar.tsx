"use client";

import { Archive, ArchiveRestore, Copy, FileDown, GitBranchPlus, Loader2, Share2 } from "lucide-react";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import {
  changeQuotationStatus,
  createQuotationRevision,
  duplicateQuotation,
  setQuotationArchived,
  setQuotationShared,
} from "../actions/quotation-actions";
import { CLIENT_VISIBLE_STATUSES, QUOTATION_STATUS_LABELS, QUOTATION_TRANSITIONS, type QuotationStatus } from "../status";

type Props = {
  id: string;
  status: QuotationStatus;
  updatedAt: string;
  isLatest: boolean;
  archived: boolean;
  shared: boolean;
  pricingComplete: boolean;
};

const DESTRUCTIVE = new Set<QuotationStatus>(["cancelled", "rejected", "expired"]);

export function QuotationActionsBar({ id, status, updatedAt, isLatest, archived, shared, pricingComplete }: Props) {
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

  const transitions = isLatest && !archived ? QUOTATION_TRANSITIONS[status] : [];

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
            {to === "pending_approval" ? "Request approval" : to === "draft" ? "Back to draft" : to === "sent" ? (status === "pending_approval" ? "Approve & mark sent" : "Mark as sent") : `Mark ${QUOTATION_STATUS_LABELS[to].toLowerCase()}`}
          </Button>
        ))}
        {pricingComplete ? (
          <a href={`/quotations/${id}/pdf`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            <FileDown aria-hidden /> PDF
          </a>
        ) : (
          <Button size="sm" variant="outline" disabled title="Every item needs a price first">
            <FileDown aria-hidden /> PDF
          </Button>
        )}
        {isLatest && status !== "draft" && !archived && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => setRevising(true)}>
            <GitBranchPlus aria-hidden /> New version
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => duplicateQuotation(id), (newId) => `/quotations/${newId}`)}>
          <Copy aria-hidden /> Duplicate
        </Button>
        {CLIENT_VISIBLE_STATUSES.includes(status) && !archived && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setQuotationShared(id, !shared))}>
            <Share2 aria-hidden /> {shared ? "Stop sharing with client" : "Share with client"}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setQuotationArchived(id, !archived))}>
          {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />} {archived ? "Restore" : "Archive"}
        </Button>
        {pending && <Loader2 className="size-4 animate-spin self-center text-muted-foreground" aria-label="Working" />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !pending && !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "sent" ? "Mark this quotation as sent?" : `Mark as ${confirm ? QUOTATION_STATUS_LABELS[confirm].toLowerCase() : ""}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "sent"
                ? "The quotation is locked after sending: later changes create a new version. Nothing is emailed automatically; download the PDF to send it yourself."
                : "This status is final for this version."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep status</AlertDialogCancel>
            <Button variant={confirm === "sent" ? "default" : "destructive"} disabled={pending} onClick={() => confirm && run(() => changeQuotationStatus(id, updatedAt, confirm))}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Confirm
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={revising} onOpenChange={(open) => !pending && setRevising(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create a new version?</AlertDialogTitle>
            <AlertDialogDescription>
              The current version stays unchanged with its prices. The new version starts as a draft with the same items.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea aria-label="Reason for the revision" placeholder="Reason (optional), e.g. customer asked for a different worktop" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button disabled={pending} onClick={() => run(() => createQuotationRevision(id, reason), (newId) => `/quotations/${newId}`)}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Create version
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
