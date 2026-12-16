"use client";

import { Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { publishDesignReview, recordDecisionForClient } from "../../actions/client-management-actions";
import { DECISION_LABELS, DESIGN_DECISIONS, type DesignDecision } from "../../status";

const NONE = "none";

type PublishProps = { projectId: string; quotations: { id: string; label: string }[]; canPublish: boolean; disabledReason: string | null };

/** Publishes the current canonical design as a new reviewable version (optionally with a shared quotation). */
export function PublishReviewForm({ projectId, quotations, canPublish, disabledReason }: PublishProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [quotationId, setQuotationId] = useState(NONE);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>();
  const items = [{ value: NONE, label: "No quotation" }, ...quotations.map((q) => ({ value: q.id, label: q.label }))];

  const publish = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await publishDesignReview({ projectId, quotationId: quotationId === NONE ? null : quotationId, message });
      if (!result.ok) return setError(result.error);
      setMessage("");
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Quotation for this version</Label>
          <Select items={items} value={quotationId} onValueChange={(v) => v && setQuotationId(v)} disabled={!canPublish || pending}>
            <SelectTrigger className="w-full" aria-label="Quotation for this version">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Only quotations already sent and shared with the client are listed.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="publish-message">Message to the client (optional)</Label>
          <Textarea id="publish-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={3} disabled={!canPublish || pending} />
        </div>
      </div>
      <Button onClick={publish} disabled={!canPublish || pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} Publish for client review
      </Button>
      {disabledReason && <p className="text-sm text-muted-foreground">{disabledReason}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

type RecordProps = { projectId: string; reviewId: string; clients: { id: string; label: string }[] };

/** Records a decision the client gave outside the portal; attributed to the client and to the employee recording it. */
export function RecordDecisionForm({ projectId, reviewId, clients }: RecordProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [decision, setDecision] = useState<DesignDecision>("approved");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string>();
  const clientItems = clients.map((c) => ({ value: c.id, label: c.label }));
  const decisionItems = DESIGN_DECISIONS.map((d) => ({ value: d, label: DECISION_LABELS[d] }));

  if (clients.length === 0) return <p className="text-sm text-muted-foreground">Share the project with a client to record decisions on their behalf.</p>;

  const submit = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await recordDecisionForClient({ reviewId, decision, comment, onBehalfOf: clientId }, projectId);
      if (!result.ok) return setError(result.error);
      setComment("");
      router.refresh();
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Client</Label>
          <Select items={clientItems} value={clientId} onValueChange={(v) => v && setClientId(v)}>
            <SelectTrigger className="w-full" aria-label="Client">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {clientItems.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Decision</Label>
          <Select items={decisionItems} value={decision} onValueChange={(v) => v && setDecision(v as DesignDecision)}>
            <SelectTrigger className="w-full" aria-label="Decision">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {decisionItems.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="record-comment">How was the decision given? {decision === "approved" ? "(optional)" : "(required)"}</Label>
        <Textarea id="record-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={2} placeholder="e.g. Approved in the showroom meeting on 12 May" />
      </div>
      <Button variant="outline" onClick={submit} disabled={pending || !clientId || (decision !== "approved" && !comment.trim())}>
        {pending && <Loader2 className="animate-spin" aria-hidden />} Record decision
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
