"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/features/projects/format";

import { cancelChangeRequest, replyToChangeRequest } from "../actions/portal-actions";
import type { ClientChangeRequest } from "../queries/portal-queries";
import { categoryLabel, changeRequestStatusLabel, clientChangeRequestActions } from "../status";

function RequestItem({ request, projectId, reviewLabel }: { request: ClientChangeRequest; projectId: string; reviewLabel: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string>();
  const actions = request.mine ? clientChangeRequestActions(request.status) : { cancel: false, reply: false };

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(undefined);
      const result = await fn();
      if (!result.ok) setError(result.error);
      else {
        setReply("");
        router.refresh();
      }
    });

  return (
    <li className="space-y-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium break-words">{request.title}</p>
        <Badge variant="outline">{categoryLabel(request.category)}</Badge>
        <Badge variant={request.status === "waiting_for_client" ? "default" : "secondary"}>{changeRequestStatusLabel(request.status)}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {formatDateTime(request.created_at)}
        {reviewLabel ? ` · about ${reviewLabel}` : ""}
      </p>
      <p className="text-sm whitespace-pre-wrap break-words">{request.description}</p>
      {request.imageUrl && (
        // Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity).
        // eslint-disable-next-line @next/next/no-img-element
        <img src={request.imageUrl} alt={`Reference for ${request.title}`} className="max-h-48 rounded-md border object-contain" />
      )}
      {request.response && (
        <div className="rounded-md bg-muted p-2 text-sm">
          <p className="text-xs font-medium text-muted-foreground">Workshop response{request.responded_at ? ` · ${formatDateTime(request.responded_at)}` : ""}</p>
          <p className="whitespace-pre-wrap break-words">{request.response}</p>
        </div>
      )}
      {request.client_reply && (
        <div className="rounded-md border p-2 text-sm">
          <p className="text-xs font-medium text-muted-foreground">Your reply</p>
          <p className="whitespace-pre-wrap break-words">{request.client_reply}</p>
        </div>
      )}
      {actions.reply && (
        <div className="space-y-2">
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={5000} rows={2} aria-label="Your reply" placeholder="Your reply to the workshop" />
          <Button size="sm" disabled={pending || !reply.trim()} onClick={() => run(() => replyToChangeRequest({ id: request.id, reply }, projectId))}>
            Send reply
          </Button>
        </div>
      )}
      {actions.cancel && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => cancelChangeRequest(request.id, projectId))}>
          {pending && <Loader2 className="animate-spin" aria-hidden />} Cancel request
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

export function ChangeRequestList({ requests, projectId, reviewLabels }: { requests: ClientChangeRequest[]; projectId: string; reviewLabels: Record<string, string> }) {
  if (requests.length === 0) return <p className="text-sm text-muted-foreground">No change requests yet.</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {requests.map((r) => (
        <RequestItem key={r.id} request={r} projectId={projectId} reviewLabel={r.design_review_id ? (reviewLabels[r.design_review_id] ?? null) : null} />
      ))}
    </ul>
  );
}
