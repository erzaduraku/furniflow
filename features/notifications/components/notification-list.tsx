"use client";

import { Check, CheckCheck, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { Tables } from "@/types/database";
import { formatDateTime } from "@/features/projects/format";
import { dbDetailSq, dbTextSq } from "@/lib/i18n/db-messages";
import { cn } from "@/lib/utils";

import { markAllNotificationsRead, markNotificationRead } from "../actions";

export function NotificationList({ rows }: { rows: Tables<"notifications">[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const unread = rows.some((r) => !r.read_at);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(undefined);
      const result = await fn();
      if (!result.ok) setError(result.error);
      router.refresh();
    });

  if (rows.length === 0) return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Ende nuk ka njoftime.</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-2">
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Po ruhet" />}
        <Button variant="outline" size="sm" disabled={!unread || pending} onClick={() => run(markAllNotificationsRead)}>
          <CheckCheck aria-hidden /> Shëno të gjitha si të lexuara
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ul className="divide-y rounded-lg border">
        {rows.map((n) => (
          <li key={n.id} className={cn("flex flex-col gap-2 p-3 sm:flex-row sm:items-start", !n.read_at && "bg-primary/5")}>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="flex items-center gap-2 text-sm font-medium">
                {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="I palexuar" />}
                {n.link ? (
                  <Link href={n.link} className="hover:underline" onClick={() => !n.read_at && void markNotificationRead(n.id)}>
                    {dbTextSq(n.title)}
                  </Link>
                ) : (
                  dbTextSq(n.title)
                )}
              </p>
              {n.body && <p className="text-sm break-words text-muted-foreground">{dbDetailSq(n.type, n.body)}</p>}
              <p className="text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p>
            </div>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => markNotificationRead(n.id, !n.read_at))}>
              <Check aria-hidden /> {n.read_at ? "Shëno si të palexuar" : "Shëno si të lexuar"}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
