"use client";

import { Clapperboard, Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useWalkinFilm } from "@/features/walkin/components/create-film-button";
import { WALKIN_TEXT } from "@/features/walkin/labels";
import type { WalkinStatus } from "@/features/walkin/queries";

import { publishDesignReview, recordDecisionForClient } from "../../actions/client-management-actions";
import { DECISION_LABELS, STAFF_PORTAL } from "../../labels";
import { DESIGN_DECISIONS, type DesignDecision } from "../../status";

const NONE = "none";
const P = STAFF_PORTAL.publish;
const R = STAFF_PORTAL.record;

type PublishProps = { projectId: string; quotations: { id: string; label: string }[]; canPublish: boolean; disabledReason: string | null; /** null for staff who may not make the film. */ filmStatus: WalkinStatus | null };

/** Publishes the current canonical design as a new reviewable version (optionally with a shared quotation) and makes its film. */
export function PublishReviewForm({ projectId, quotations, canPublish, disabledReason, filmStatus }: PublishProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [quotationId, setQuotationId] = useState(NONE);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>();
  const film = useWalkinFilm(projectId);
  const items = [{ value: NONE, label: P.none }, ...quotations.map((q) => ({ value: q.id, label: q.label }))];

  const publish = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await publishDesignReview({ projectId, quotationId: quotationId === NONE ? null : quotationId, message });
      if (!result.ok) return setError(result.error);
      setMessage("");
      router.refresh();
      void film.start();
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{P.quotation}</Label>
          <Select items={items} value={quotationId} onValueChange={(v) => v && setQuotationId(v)} disabled={!canPublish || pending}>
            <SelectTrigger className="w-full" aria-label={P.quotation}>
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
          <p className="text-xs text-muted-foreground">{P.quotationHint}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="publish-message">{P.message}</Label>
          <Textarea id="publish-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={3} disabled={!canPublish || pending} />
        </div>
      </div>
      <Button onClick={publish} disabled={!canPublish || pending || film.busy}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} {P.submit}
      </Button>
      {filmStatus && filmStatus.reviewNumber !== null && filmStatus.state !== "current" && !film.made && (
        <div className="space-y-2 rounded-lg bg-attention-soft p-3 text-sm text-attention-foreground">
          <p>{WALKIN_TEXT.notSeen}</p>
          <Button type="button" variant="outline" className="h-11 bg-card text-foreground" onClick={film.start} disabled={film.busy || pending}>
            <Clapperboard aria-hidden /> {filmStatus.state === "stale" ? WALKIN_TEXT.recreate : WALKIN_TEXT.create}
          </Button>
        </div>
      )}
      {film.view}
      {disabledReason && <p className="text-sm text-muted-foreground">{disabledReason}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

type RecordProps = { projectId: string; reviewId: string; clients: { id: string; label: string }[]; hasOffer: boolean };

/** Records a decision the client gave outside the portal; attributed to the client and to the employee recording it. */
export function RecordDecisionForm({ projectId, reviewId, clients, hasOffer }: RecordProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [decision, setDecision] = useState<DesignDecision>("approved");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string>();
  const clientItems = clients.map((c) => ({ value: c.id, label: c.label }));
  const decisionItems = DESIGN_DECISIONS.map((d) => ({ value: d, label: DECISION_LABELS[d] }));

  if (clients.length === 0) return <p className="text-sm text-muted-foreground">{R.noClients}</p>;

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
          <Label>{STAFF_PORTAL.client}</Label>
          <Select items={clientItems} value={clientId} onValueChange={(v) => v && setClientId(v)}>
            <SelectTrigger className="w-full" aria-label={STAFF_PORTAL.client}>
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
          <Label>{R.decision}</Label>
          <Select items={decisionItems} value={decision} onValueChange={(v) => v && setDecision(v as DesignDecision)}>
            <SelectTrigger className="w-full" aria-label={R.decision}>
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
        <Label htmlFor="record-comment">{R.how(decision === "approved")}</Label>
        <Textarea id="record-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} rows={2} placeholder={R.placeholder} />
      </div>
      {hasOffer && decision === "approved" && <p className="text-sm text-muted-foreground">{R.acceptsOffer}</p>}
      <Button variant="outline" onClick={submit} disabled={pending || !clientId || (decision !== "approved" && !comment.trim())}>
        {pending && <Loader2 className="animate-spin" aria-hidden />} {R.submit}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
