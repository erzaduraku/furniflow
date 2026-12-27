"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { decideDesign } from "../actions/portal-actions";
import { PORTAL } from "../labels";
import type { DesignDecision } from "../status";

const L = PORTAL.approve;
const CHOICES = ["approved", "changes_requested", "rejected"] as const satisfies readonly DesignDecision[];

type Props = { projectId: string; reviewId: string; reviewNumber: number; offer: string | null };

/** Approve the published version, request changes or reject it. The decision applies to exactly this version. */
export function DesignDecisionPanel({ projectId, reviewId, reviewNumber, offer }: Props) {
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
      if (!result.ok) return setError(L.failed);
      setChoice(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-pretty text-ink-2">{L.applies(reviewNumber, offer)}</p>
      <div className="grid gap-2">
        {CHOICES.map((c) => (
          <Button key={c} variant={c === "approved" ? "default" : "outline"} aria-pressed={choice === c} className={cn("h-13 text-base", choice === c && "ring-2 ring-ring ring-offset-2")} onClick={() => setChoice(c)} disabled={pending}>
            {L.choices[c]}
          </Button>
        ))}
      </div>
      {choice && (
        <div className="space-y-2">
          <Label htmlFor="decision-comment">{choice === "approved" ? L.comment : L.why}</Label>
          <Textarea id="decision-comment" value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} rows={3} className="text-base" />
          <div className="flex gap-2">
            <Button className="h-11 flex-1" onClick={submit} disabled={pending || (choice !== "approved" && !comment.trim())}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {L.confirm[choice]}
            </Button>
            <Button variant="ghost" className="h-11" onClick={() => setChoice(null)} disabled={pending}>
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
