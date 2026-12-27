import { CheckCircle2, Circle, Factory, FileText, MessageSquare, Receipt, Share2, Truck } from "lucide-react";

import { formatDateTime } from "@/features/projects/format";
import { dbDetailSq, dbTextSq } from "@/lib/i18n/db-messages";

import { STAFF_PORTAL } from "../labels";
import type { TimelineRow } from "../types";

function iconFor(type: string) {
  if (type.startsWith("design_approved") || type.endsWith("completed")) return CheckCircle2;
  if (type.startsWith("design")) return FileText;
  if (type.startsWith("quotation")) return Receipt;
  if (type.startsWith("change_request")) return MessageSquare;
  if (type.startsWith("production") || type === "ready_for_installation") return Factory;
  if (type.startsWith("installation")) return Truck;
  if (type === "project_shared") return Share2;
  return Circle;
}

/** Recorded project events, newest first (from `project_timeline`; nothing is inferred). */
export function ProjectTimeline({ events }: { events: TimelineRow[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">{STAFF_PORTAL.noEvents}</p>;
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {events.map((e, i) => {
        const Icon = iconFor(e.event_type);
        return (
          <li key={`${e.occurred_at}-${e.event_type}-${i}`} className="relative">
            <span className="absolute top-0.5 -left-[1.95rem] flex size-5 items-center justify-center rounded-full border bg-background">
              <Icon className="size-3 text-primary" aria-hidden />
            </span>
            <p className="text-sm font-medium break-words">{dbTextSq(e.title)}</p>
            {e.detail && <p className="text-sm break-words text-muted-foreground">{dbDetailSq(e.event_type, e.detail)}</p>}
            <p className="text-xs text-muted-foreground">{formatDateTime(e.occurred_at)}</p>
          </li>
        );
      })}
    </ol>
  );
}
