import { CalendarClock } from "lucide-react";

import { formatDateTimeSq, formatTimeSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { groupPortalAppointments, type PortalAppointment } from "../appointments";
import { PORTAL_APPOINTMENT_LABELS as L } from "../labels";

function Row({ row, past }: { row: PortalAppointment; past: boolean }) {
  return (
    <li className={cn("flex items-start gap-3 rounded-xl border p-3", past && "opacity-70")}>
      <CalendarClock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 text-sm">
        <p className="font-medium">{L.kinds[row.kind] ?? row.kind}</p>
        <p className="text-muted-foreground">
          {formatDateTimeSq(row.starts_at)}–{formatTimeSq(row.ends_at)}
          {row.status === "done" && ` · ${L.done}`}
        </p>
      </div>
    </li>
  );
}

/** "Takimet": measurement, meetings and installation dates of the project, as the client may see them. */
export function AppointmentsCard({ appointments, now }: { appointments: PortalAppointment[] | null; now: Date }) {
  const groups = appointments ? groupPortalAppointments(appointments, now) : null;
  return (
    <section aria-labelledby="portal-appointments" className="h-fit rounded-[14px] border bg-card p-5">
      <h2 id="portal-appointments" className="mb-3 font-semibold">{L.title}</h2>
      {!groups ? (
        <p className="text-sm text-destructive">{L.loadError}</p>
      ) : groups.upcoming.length + groups.past.length === 0 ? (
        <p className="text-sm text-muted-foreground">{L.empty}</p>
      ) : (
        <div className="space-y-4">
          {groups.upcoming.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase">{L.upcoming}</h3>
              <ul className="space-y-2">{groups.upcoming.map((row) => <Row key={row.id} row={row} past={false} />)}</ul>
            </div>
          )}
          {groups.past.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase">{L.past}</h3>
              <ul className="space-y-2">{groups.past.map((row) => <Row key={row.id} row={row} past />)}</ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
