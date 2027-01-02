"use client";

import { Check, Loader2, MessageSquare, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { markQuotationViewed, respondToQuotation } from "../actions/portal-actions";
import { CLIENT_PORTAL } from "../labels";

const L = CLIENT_PORTAL.quotation;

/** Marks a newly sent quotation as viewed once (a mutation, not a data fetch). */
export function MarkQuotationViewed({ quotationId, status }: { quotationId: string; status: string }) {
  const router = useRouter();
  useEffect(() => {
    if (status !== "sent") return;
    void markQuotationViewed(quotationId).then(() => router.refresh());
  }, [quotationId, status, router]);
  return null;
}

type Props = {
  quotationId: string;
  projectId: string;
  canDecide: boolean;
  /** Set while the offer belongs to a design awaiting approval: one approval accepts both. */
  approveHref?: string | null;
};

/** Accept, reject or comment. Accepting does not start production; the workshop confirms the next steps. */
export function QuotationResponse({ quotationId, projectId, canDecide, approveHref }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [comment, setComment] = useState("");
  const [confirm, setConfirm] = useState<"accepted" | "rejected" | null>(null);
  const [error, setError] = useState<string>();

  const send = (response: "accepted" | "rejected" | "comment") =>
    startTransition(async () => {
      setError(undefined);
      const result = await respondToQuotation({ quotationId, response, comment }, projectId);
      if (!result.ok) return setError(result.error);
      setComment("");
      setConfirm(null);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="q-comment">{L.comment} {canDecide ? L.commentOptional : ""}</Label>
        <Textarea id="q-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={3} />
      </div>
      <div className="flex flex-wrap gap-2">
        {canDecide && (
          <>
            {approveHref ? (
              <Link href={approveHref} className={buttonVariants({ size: "sm" })}>
                <Check aria-hidden /> {L.approveDesign}
              </Link>
            ) : (
              <Button size="sm" onClick={() => setConfirm("accepted")} disabled={pending}>
                <Check aria-hidden /> {L.accept}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setConfirm("rejected")} disabled={pending}>
              <X aria-hidden /> {L.reject}
            </Button>
          </>
        )}
        <Button size="sm" variant="outline" onClick={() => send("comment")} disabled={pending || !comment.trim()}>
          <MessageSquare aria-hidden /> {L.sendComment}
        </Button>
        {pending && <Loader2 className="size-4 animate-spin self-center text-muted-foreground" aria-label={L.saving} />}
      </div>
      {confirm && (
        <div role="alertdialog" aria-label={L.confirm} className="space-y-2 rounded-md border p-3 text-sm">
          <p>
            {confirm === "accepted"
              ? L.confirmAccept
              : L.confirmReject}
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant={confirm === "rejected" ? "destructive" : "default"} onClick={() => send(confirm)} disabled={pending}>
              {L.confirm}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(null)} disabled={pending}>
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
    </div>
  );
}
