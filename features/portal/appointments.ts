// Client-facing appointment list. Pure: input is what public.portal_appointments returns (never notes).

export type PortalAppointment = { id: string; kind: string; starts_at: string; ends_at: string; status: string };

export type PortalAppointmentGroups = { upcoming: PortalAppointment[]; past: PortalAppointment[] };

/** Hides cancelled appointments; upcoming soonest first, past most recent first. */
export function groupPortalAppointments(rows: readonly PortalAppointment[], now: Date): PortalAppointmentGroups {
  const visible = rows.filter((row) => row.status !== "cancelled");
  const isPast = (row: PortalAppointment) => row.status === "done" || new Date(row.ends_at).getTime() < now.getTime();
  return {
    upcoming: visible.filter((row) => !isPast(row)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    past: visible.filter(isPast).sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
  };
}
