"use client";

import { Copy, Loader2, Mail, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/features/projects/format";

import { createInvitation, revokeClientShare, revokeInvitation, shareProjectWithClient } from "../../actions/client-management-actions";
import { INVITATION_STATUS_LABELS } from "../../invitations";
import type { ClientShare, InvitationListItem } from "../../queries/client-management-queries";

type Props = { projectId: string; shares: ClientShare[]; invitations: InvitationListItem[]; isAdmin: boolean };

/** Who can see the project in the client portal: direct shares with existing client accounts, and invitations. */
export function SharingPanel({ projectId, shares, invitations, isAdmin }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [shareEmail, setShareEmail] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [days, setDays] = useState("7");
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    startTransition(async () => {
      setError(undefined);
      const result = await fn();
      if (!result.ok) return setError(result.error);
      after?.();
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h3 className="text-sm font-medium">Clients with access</h3>
        {shares.length === 0 ? (
          <p className="text-sm text-muted-foreground">The project is not shared with any client.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shares.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
                <span className="min-w-0 break-words">
                  <span className="font-medium">{s.name ?? s.email ?? "Client"}</span>
                  {s.name && s.email && <span className="ml-2 text-muted-foreground">{s.email}</span>}
                  <span className="ml-2 text-xs text-muted-foreground">since {formatDate(s.createdAt)}</span>
                </span>
                {isAdmin && (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => revokeClientShare(s.id, projectId))}>
                    <X aria-hidden /> Revoke access
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {isAdmin && (
        <>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => shareProjectWithClient({ projectId, email: shareEmail }), () => setShareEmail(""));
            }}
          >
            <Label htmlFor="share-email">Share with an existing client account</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="share-email" type="email" required value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} placeholder="client@example.com" />
              <Button type="submit" disabled={pending}>
                <UserPlus aria-hidden /> Share
              </Button>
            </div>
          </form>

          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              setLink(null);
              setCopied(false);
              startTransition(async () => {
                setError(undefined);
                const result = await createInvitation({ projectId, email: inviteEmail, days });
                if (!result.ok) return setError(result.error);
                setLink({ url: `${window.location.origin}${result.path}`, expiresAt: result.expiresAt });
                setInviteEmail("");
                router.refresh();
              });
            }}
          >
            <Label htmlFor="invite-email">Invite by email (single-use link)</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="invite-email" type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="client@example.com" />
              <Input aria-label="Valid for days" type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} className="sm:w-24" />
              <Button type="submit" disabled={pending}>
                <Mail aria-hidden /> Create link
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              The link is shown once. Send it to the client yourself; FurniFlow sends no emails. The client must sign in with this email address.
            </p>
          </form>
          {link && (
            <div role="status" className="space-y-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950">
              <p className="font-medium">Invitation link (valid until {formatDate(link.expiresAt)}):</p>
              <code className="block break-all">{link.url}</code>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(link.url).then(() => setCopied(true))}
              >
                <Copy aria-hidden /> {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
          )}

          {invitations.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-medium">Invitations</h3>
              <ul className="divide-y rounded-lg border">
                {invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
                    <span className="flex min-w-0 flex-wrap items-center gap-2 break-words">
                      {inv.email}
                      <Badge variant={inv.status === "pending" ? "default" : "outline"}>{INVITATION_STATUS_LABELS[inv.status]}</Badge>
                      <span className="text-xs text-muted-foreground">
                        created {formatDate(inv.createdAt)} · {inv.status === "accepted" && inv.acceptedAt ? `accepted ${formatDate(inv.acceptedAt)}` : `expires ${formatDate(inv.expiresAt)}`}
                      </span>
                    </span>
                    {inv.status === "pending" && (
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => revokeInvitation(inv.id, projectId))}>
                        <X aria-hidden /> Revoke
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Saving" />}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
