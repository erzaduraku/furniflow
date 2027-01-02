"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/features/projects/format";

import { updateChangeRequest } from "../../actions/client-management-actions";
import type { Tables } from "@/types/database";
import { CHANGE_REQUEST_STATUS_LABELS, SEND_LABELS, STAFF_PORTAL } from "../../labels";
import { CHANGE_REQUEST_TRANSITIONS, categoryLabel, changeRequestStatusLabel, isChangeRequestStatus } from "../../status";

type Request = Tables<"change_requests"> & { imageUrl: string | null };
const NONE = "none";
const L = STAFF_PORTAL.requests;

type EditorProps = { request: Request; number: number; projectId: string; reviews: { id: string; label: string }[]; canEdit: boolean; designHref: string };

function RequestEditor({ request, number, projectId, reviews, canEdit, designHref }: EditorProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState(request.status);
  const [response, setResponse] = useState(request.response ?? "");
  const [resolvedIn, setResolvedIn] = useState(request.resolved_in_review_id ?? NONE);
  const [error, setError] = useState<string>();
  const [replying, setReplying] = useState(false);
  const final = isChangeRequestStatus(request.status) && CHANGE_REQUEST_TRANSITIONS[request.status].length === 0;
  const statusItems = isChangeRequestStatus(request.status)
    ? [request.status, ...CHANGE_REQUEST_TRANSITIONS[request.status].filter((s) => s !== "cancelled")].map((s) => ({ value: s, label: CHANGE_REQUEST_STATUS_LABELS[s] }))
    : [];
  const reviewItems = [{ value: NONE, label: L.notLinked }, ...reviews.map((r) => ({ value: r.id, label: r.label }))];
  const reviewLabel = (id: string | null) => reviews.find((r) => r.id === id)?.label;

  const save = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await updateChangeRequest({ id: request.id, status, response, resolvedInReviewId: resolvedIn === NONE ? null : resolvedIn }, projectId);
      if (!result.ok) return setError(result.error);
      router.refresh();
    });

  return (
    <li className="space-y-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium break-words">
          {number}. {request.title}
        </p>
        <Badge variant="outline">{categoryLabel(request.category)}</Badge>
        <Badge variant={request.status === "submitted" ? "default" : "secondary"}>{changeRequestStatusLabel(request.status)}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {formatDateTime(request.created_at)}
        {reviewLabel(request.design_review_id) ? L.about(reviewLabel(request.design_review_id)!) : ""}
      </p>
      <p className="text-sm whitespace-pre-wrap break-words">{request.description}</p>
      {request.imageUrl && (
        // Signed, short-lived storage URL.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={request.imageUrl} alt={L.imageAlt(request.title)} className="max-h-48 rounded-md border object-contain" />
      )}
      {request.client_reply && (
        <div className="rounded-md border p-2 text-sm">
          <p className="text-xs font-medium text-muted-foreground">{L.clientReply}</p>
          <p className="whitespace-pre-wrap break-words">{request.client_reply}</p>
        </div>
      )}
      {canEdit && !final && (
        <div className="flex flex-wrap gap-2">
          <Link href={designHref} className={buttonVariants({ size: "sm" })}>
            {SEND_LABELS.change}
          </Link>
          <Button size="sm" variant="outline" aria-expanded={replying} onClick={() => setReplying((open) => !open)}>
            {replying ? SEND_LABELS.closeReply : SEND_LABELS.reply}
          </Button>
        </div>
      )}
      {canEdit && !final && replying ? (
        <div className="space-y-3 rounded-md bg-muted/40 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{L.status}</Label>
              <Select items={statusItems} value={status} onValueChange={(v) => v && setStatus(v)}>
                <SelectTrigger className="w-full" aria-label={L.status}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusItems.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                      {i.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{L.implementedIn}</Label>
              <Select items={reviewItems} value={resolvedIn} onValueChange={(v) => v && setResolvedIn(v)}>
                <SelectTrigger className="w-full" aria-label={L.implementedIn}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {reviewItems.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                      {i.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`response-${request.id}`}>{L.response}</Label>
            <Textarea id={`response-${request.id}`} value={response} onChange={(e) => setResponse(e.target.value)} maxLength={5000} rows={2} />
          </div>
          <Button size="sm" onClick={save} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />} {L.save}
          </Button>
        </div>
      ) : (
        request.response && (
          <div className="rounded-md bg-muted p-2 text-sm">
            <p className="text-xs font-medium text-muted-foreground">{L.responseShort}</p>
            <p className="whitespace-pre-wrap break-words">{request.response}</p>
          </div>
        )
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

/** Review and answer client change requests. Changing the design itself happens in the room and furniture editors. */
export function StaffChangeRequests({ requests, projectId, reviews, canEdit, designHref }: { requests: Request[]; projectId: string; reviews: { id: string; label: string }[]; canEdit: boolean; designHref: string }) {
  if (requests.length === 0) return <p className="text-sm text-muted-foreground">{L.empty}</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {requests.map((r, i) => (
        // The list is newest first; a request keeps its number.
        <RequestEditor key={r.id} request={r} number={requests.length - i} projectId={projectId} reviews={reviews} canEdit={canEdit} designHref={designHref} />
      ))}
    </ul>
  );
}
