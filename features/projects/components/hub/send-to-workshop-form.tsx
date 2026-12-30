"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { sendToWorkshop } from "../../actions/hub-actions";
import { HUB_LABELS } from "../../labels";

const L = HUB_LABELS.next.production;
const INPUT = "h-12 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:text-sm";

export function SendToWorkshopForm({ projectId, staff, cuttingListHref, blocked }: { projectId: string; staff: { id: string; name: string }[]; cuttingListHref: string; blocked: boolean }) {
  const router = useRouter();
  const [assigneeId, setAssigneeId] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await sendToWorkshop({ projectId, assigneeId, installationDate: date });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/production/${result.orderId}${result.warning ? "?installation=failed" : ""}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="hub-assignee" className="mb-1 block text-sm font-medium">{L.assignee}</label>
          <select id="hub-assignee" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} className={INPUT}>
            <option value="">{L.assigneeNone}</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="hub-installation" className="mb-1 block text-sm font-medium">{L.installationDate}</label>
          <input id="hub-installation" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={INPUT} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending || blocked} className={cn(buttonVariants(), "h-[50px] rounded-lg px-5 text-base")}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? L.submitting : L.primary}
        </button>
        <Link href={cuttingListHref} className={cn(buttonVariants({ variant: "outline" }), "h-[50px] rounded-lg bg-card px-5 text-base")}>
          {L.cuttingList}
        </Link>
      </div>
    </form>
  );
}
