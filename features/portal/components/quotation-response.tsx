"use client";

import { Check, Loader2, MessageSquare, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { markQuotationViewed, respondToQuotation } from "../actions/portal-actions";

/** Marks a newly sent quotation as viewed once (a mutation, not a data fetch). */
export function MarkQuotationViewed({ quotationId, status }: { quotationId: string; status: string }) {
  const router = useRouter();
  useEffect(() => {
    if (status !== "sent") return;
    void markQuotationViewed(quotationId).then(() => router.refresh());
  }, [quotationId, status, router]);
  return null;
}

type Props = { quotationId: string; projectId: string; canDecide: boolean };

/** Accept, reject or comment. Accepting does not start production; the workshop confirms the next steps. */
export function QuotationResponse({ quotationId, projectId, canDecide }: Props) {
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
        <Label htmlFor="q-comment">Comment {canDecide ? "(optional for accept/reject)" : ""}</Label>
        <Textarea id="q-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={3} />
      </div>
      <div className="flex flex-wrap gap-2">
        {canDecide && (
          <>
            <Button size="sm" onClick={() => setConfirm("accepted")} disabled={pending}>
              <Check aria-hidden /> Accept quotation
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirm("rejected")} disabled={pending}>
              <X aria-hidden /> Reject quotation
            </Button>
          </>
        )}
        <Button size="sm" variant="outline" onClick={() => send("comment")} disabled={pending || !comment.trim()}>
          <MessageSquare aria-hidden /> Send comment
        </Button>
        {pending && <Loader2 className="size-4 animate-spin self-center text-muted-foreground" aria-label="Saving" />}
      </div>
      {confirm && (
        <div role="alertdialog" aria-label="Confirm" className="space-y-2 rounded-md border p-3 text-sm">
          <p>
            {confirm === "accepted"
              ? "Accept this quotation version? The workshop will confirm production and installation dates separately."
              : "Reject this quotation version? You can still comment or wait for a new version."}
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant={confirm === "rejected" ? "destructive" : "default"} onClick={() => send(confirm)} disabled={pending}>
              Confirm
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(null)} disabled={pending}>
              Cancel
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
