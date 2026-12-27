"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Chip } from "@/components/layout/design";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDateSq } from "@/lib/format/date-sq";

import { cancelChangeRequest, replyToChangeRequest } from "../../actions/portal-actions";
import { PORTAL } from "../../labels";
import type { PortalNote } from "../../queries/screen-queries";
import { clientChangeRequestActions, isChangeRequestStatus } from "../../status";

const L = PORTAL.notes;

const TONES = { resolved: "success", rejected: "neutral", cancelled: "neutral" } as const;

function SentNote({ note, projectId }: { note: PortalNote; projectId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string>();
  const can = note.mine ? clientChangeRequestActions(note.status) : { cancel: false, reply: false };

  const run = (action: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(undefined);
      const result = await action();
      if (!result.ok) return setError(L.notSaved);
      setReply("");
      router.refresh();
    });

  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-medium break-words">{note.title}</p>
        <Chip tone={TONES[note.status as keyof typeof TONES] ?? "attention"}>{isChangeRequestStatus(note.status) ? L.statuses[note.status] : note.status}</Chip>
      </div>
      <p className="text-xs text-muted-foreground">{formatDateSq(note.createdAt)}</p>
      <p className="text-sm break-words whitespace-pre-wrap">{note.text}</p>
      {note.imageUrl && (
        // Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity).
        // eslint-disable-next-line @next/next/no-img-element
        <img src={note.imageUrl} alt="" className="max-h-40 rounded-lg border object-contain" />
      )}
      {note.response && (
        <div className="rounded-lg bg-muted p-2.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">{L.answer}</p>
          <p className="break-words whitespace-pre-wrap">{note.response}</p>
        </div>
      )}
      {note.reply && (
        <div className="rounded-lg border p-2.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">{L.yourReply}</p>
          <p className="break-words whitespace-pre-wrap">{note.reply}</p>
        </div>
      )}
      {can.reply && (
        <div className="space-y-2">
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={5000} rows={2} aria-label={L.reply} placeholder={L.reply} />
          <Button className="h-11" disabled={pending || !reply.trim()} onClick={() => run(() => replyToChangeRequest({ id: note.id, reply }, projectId))}>
            {L.sendReply}
          </Button>
        </div>
      )}
      {can.cancel && (
        <Button variant="ghost" className="-ml-2.5 h-11 text-muted-foreground" disabled={pending} onClick={() => run(() => cancelChangeRequest(note.id, projectId))}>
          {L.cancel}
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

/** Notes already sent, with the workshop's answer; the client can reply when asked and withdraw an open one. */
export function SentNotes({ notes, projectId }: { notes: PortalNote[]; projectId: string }) {
  if (notes.length === 0) return null;
  return (
    <section className="rounded-card border bg-card p-4">
      <h2 className="mb-3 text-base font-semibold">{L.earlier}</h2>
      <ul className="divide-y">
        {notes.map((n) => (
          <SentNote key={n.id} note={n} projectId={projectId} />
        ))}
      </ul>
    </section>
  );
}
