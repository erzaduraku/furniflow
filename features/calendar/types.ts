export type CalendarEvent = {
  key: string;
  source: "appointment" | "installation";
  id: string;
  kind: string;
  projectId: string;
  projectName: string;
  startsAt: string;
  endsAt: string;
  status: string;
  notes: string | null;
  assigneeId: string | null;
  /** Production order of an installation (edited there, not in the calendar). */
  orderId: string | null;
};
