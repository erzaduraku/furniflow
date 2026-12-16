"use client";

import { Check, Loader2, MessageSquare, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { decideDesign } from "../actions/portal-actions";
import type { DesignDecision } from "../status";

type Props = { projectId: string; reviewId: string; reviewNumber: number; quotationLabel: string | null };

/** Approve the published version, request changes or reject it. The decision applies to exactly this version. */
export function DesignDecisionPanel({ projectId, reviewId, reviewNumber, quotationLabel }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [choice, setChoice] = useState<DesignDecision | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    if (!choice) return;
    setError(undefined);
    startTransition(async () => {
      const result = await decideDesign({ reviewId, decision: choice, comment }, projectId);
      if (!result.ok) setError(result.error);
      else {
        setChoice(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <div className="space-y-1">
        <p className="text-sm font-medium">Your decision on design version {reviewNumber}</p>
        <p className="text-xs text-muted-foreground">
          Your decision is recorded for this exact version{quotationLabel ? ` and quotation ${quotationLabel}` : ""}. If the design changes later, you will be asked
          to review it again. This is a design confirmation, not an electronic signature.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={choice === "approved" ? "default" : "outline"} onClick={() => setChoice("approved")} disabled={pending}>
          <Check aria-hidden /> Approve design
        </Button>
        <Button size="sm" variant={choice === "changes_requested" ? "default" : "outline"} onClick={() => setChoice("changes_requested")} disabled={pending}>
          <MessageSquare aria-hidden /> Request changes
        </Button>
        <Button size="sm" variant={choice === "rejected" ? "destructive" : "outline"} onClick={() => setChoice("rejected")} disabled={pending}>
          <X aria-hidden /> Reject
        </Button>
      </div>
      {choice && (
        <div className="space-y-2">
          <Label htmlFor="decision-comment">{choice === "approved" ? "Comment (optional)" : "What should change? (required)"}</Label>
          <Textarea id="decision-comment" value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} rows={3} />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={submit} disabled={pending || (choice !== "approved" && !comment.trim())}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Confirm: {choice === "approved" ? "approve" : choice === "rejected" ? "reject" : "request changes"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setChoice(null)} disabled={pending}>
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
