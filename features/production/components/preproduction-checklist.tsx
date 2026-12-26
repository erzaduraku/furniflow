"use client";

import { AlertCircle, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { requestFromClient, setPreproductionCheck } from "../actions/preproduction-actions";
import { PREPRODUCTION_LABELS as L } from "../labels";
import type { ManualCheckItem } from "../preproduction";

export type ChecklistRow = {
  key: string;
  done: boolean;
  /** Asked from the client and still open. */
  warning: boolean;
  title: string;
  sub: string;
  /** Set for the checks staff tick by hand. */
  manual?: { item: ManualCheckItem; canRequest: boolean };
  link?: { href: string; label: string };
};

const BUTTON = "h-11 rounded-lg bg-card";

export function PreproductionChecklist({ projectId, rows, canEdit }: { projectId: string; rows: ChecklistRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState<ManualCheckItem>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>();

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startTransition(async () => {
      setError(undefined);
      const result = await action();
      if (!result.ok) return setError(result.error);
      setAsking(undefined);
      router.refresh();
    });

  return (
    <>
      <ol>
        {rows.map((row) => (
          <li key={row.key} className="border-b border-line-soft py-3.5 last:border-b-0">
            <div className="flex flex-wrap items-center gap-3.5">
              <span
                aria-hidden
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full",
                  row.done ? "bg-primary text-primary-foreground" : row.warning ? "bg-attention-soft text-attention-foreground" : "border-2 border-input",
                )}
              >
                {row.done ? <Check className="size-4" /> : row.warning ? <AlertCircle className="size-4" /> : null}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">{row.title}</p>
                <p className={cn("text-[13px]", row.warning ? "text-attention-foreground" : "text-muted-foreground")}>{row.sub}</p>
              </div>
              {row.link && (
                <Link href={row.link.href} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
                  {row.link.label}
                </Link>
              )}
              {row.manual && canEdit && (
                <div className="flex flex-wrap gap-2">
                  {!row.done && row.manual.canRequest && (
                    <Button
                      variant="outline"
                      className={BUTTON}
                      disabled={pending}
                      onClick={() => {
                        setAsking(row.manual!.item);
                        setMessage(L.manual[row.manual!.item].request);
                        setError(undefined);
                      }}
                    >
                      {L.askClient}
                    </Button>
                  )}
                  <Button variant={row.done ? "ghost" : "outline"} className={row.done ? "h-11" : BUTTON} disabled={pending} onClick={() => run(() => setPreproductionCheck(projectId, row.manual!.item, !row.done))}>
                    {row.done ? L.undo : L.markDone}
                  </Button>
                </div>
              )}
            </div>
            {row.manual && asking === row.manual.item && (
              <div className="mt-3 space-y-2 pl-[42px]">
                <Textarea aria-label={L.message} maxLength={1000} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
                <div className="flex gap-2">
                  <Button className="h-11 rounded-lg" disabled={pending || !message.trim()} onClick={() => run(() => requestFromClient(projectId, row.manual!.item, message))}>
                    {pending && <Loader2 className="animate-spin" aria-hidden />}
                    {L.send}
                  </Button>
                  <Button variant="ghost" className="h-11" disabled={pending} onClick={() => setAsking(undefined)}>
                    {L.cancel}
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="pb-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
