import Link from "next/link";
import { CalendarClock } from "lucide-react";

import { formatDateSq, formatDateTimeSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { HUB_LABELS as L } from "../../labels";
import type { ProjectHubData } from "../../queries/hub-queries";

const KIND: Record<string, string> = { measurement: "Matje", meeting: "Takim · oferta", installation: "Montim" };
const KIND_TAG: Record<string, string> = {
  measurement: "bg-measure-soft text-measure",
  meeting: "bg-attention-soft text-attention-foreground",
  installation: "bg-success-soft text-success",
};

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-xl border bg-card p-4 sm:p-5">
      <h2 id={id} className="mb-1 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const LINK = "inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline";

export function CustomerCard({ projectId, customer }: { projectId: string; customer: { id: string; name: string; phone: string | null; email: string | null } }) {
  return (
    <Card id="hub-customer" title={L.customer}>
      <Link href={`/customers/${customer.id}`} className="font-semibold hover:underline">{customer.name}</Link>
      {customer.phone && <a href={`tel:${customer.phone}`} className="text-sm text-muted-foreground hover:underline">{customer.phone}</a>}
      {customer.email && <a href={`mailto:${customer.email}`} className="text-sm break-all text-muted-foreground hover:underline">{customer.email}</a>}
      <Link href={`/projects/${projectId}/client`} className={LINK}>{L.clientView}</Link>
    </Card>
  );
}

export function AppointmentsList({ projectId, hub, canEdit }: { projectId: string; hub: ProjectHubData; canEdit: boolean }) {
  const rows = hub.appointments.filter((row) => row.status !== "cancelled");
  return (
    <Card id="hub-appointments" title={L.appointments}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{L.appointmentsEmpty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start gap-3 text-sm">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <span className={cn("rounded-sm px-2 py-0.5 text-xs font-semibold", KIND_TAG[row.kind])}>{KIND[row.kind] ?? row.kind}</span>
                <p className="mt-1">{formatDateTimeSq(row.startsAt)}</p>
                {row.notes && <p className="text-xs break-words text-muted-foreground">{row.notes}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && <Link href={`/calendar?add=${projectId}`} className={LINK}>{L.addAppointment}</Link>}
    </Card>
  );
}

export function TimelineCard({ hub }: { hub: ProjectHubData }) {
  return (
    <Card id="hub-timeline" title={L.timeline}>
      {hub.timeline.length === 0 ? (
        <p className="text-sm text-muted-foreground">{L.timelineEmpty}</p>
      ) : (
        <ol className="space-y-2">
          {hub.timeline.map((event, index) => (
            <li key={`${event.occurredAt}-${index}`} className="flex gap-3 text-sm">
              <span className="w-[72px] shrink-0 text-xs text-muted-foreground">{formatDateSq(event.occurredAt)}</span>
              <span className="min-w-0 break-words">{event.title}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function DocumentsCard({ projectId, hub }: { projectId: string; hub: ProjectHubData }) {
  const quotation = hub.facts.quotation;
  const hasAny = quotation || hub.order || hub.hasManufacturingSnapshot || hub.renders.length > 0;
  return (
    <Card id="hub-documents" title={L.documents}>
      {!hasAny && <p className="text-sm text-muted-foreground">{L.documentsEmpty}</p>}
      {quotation && (
        <a href={`/quotations/${quotation.id}/pdf`} className={LINK}>{L.documentQuotation(quotation.number)}</a>
      )}
      {hub.renders.map((r) => (
        <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className={LINK}>{L.documentRender(r.label)}</a>
      ))}
      {hub.order && <Link href={`/production/${hub.order.id}`} className={LINK}>{L.documentOrder}</Link>}
      {hub.hasManufacturingSnapshot && (
        <>
          <a href={`/projects/${projectId}/manufacturing/export/cutting-list`} className={LINK}>{L.documentCutting}</a>
          {hub.order ? (
            <Link href={`/production/${hub.order.id}/plani`} className={LINK}>{L.documentPlan}</Link>
          ) : (
            <a href={`/projects/${projectId}/manufacturing/export/cutting-layouts`} className={LINK}>{L.documentLayouts}</a>
          )}
          <Link href={`/projects/${projectId}/manufacturing/print`} className={LINK}>{L.documentPrint}</Link>
        </>
      )}
    </Card>
  );
}
