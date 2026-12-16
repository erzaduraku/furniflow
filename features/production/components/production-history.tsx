import { formatDateTime, personName } from "@/features/projects/format";

import type { ProductionEvent } from "../queries/production-queries";
import { INSTALLATION_STATUS_LABELS, PRODUCTION_STATUS_LABELS, TASK_STATUS_LABELS } from "../status";

const label = (map: Record<string, string>, value: string | null) => (value ? (map[value] ?? value) : "—");

function describe(e: ProductionEvent, names: Map<string, string>): string {
  const person = (id: string | null) => (id ? (names.get(id) ?? "a staff member") : "nobody");
  const title = typeof e.details.title === "string" ? `“${e.details.title}”` : "a task";
  switch (e.event_type) {
    case "order_created":
      return `Production order created${e.details.source_project_version ? ` from project version ${String(e.details.source_project_version)}` : ""}`;
    case "status_changed":
      return `Stage: ${label(PRODUCTION_STATUS_LABELS, e.from_value)} → ${label(PRODUCTION_STATUS_LABELS, e.to_value)}`;
    case "order_assigned":
      return `Order assigned to ${person(e.to_value)}`;
    case "task_created":
      return `Task ${title} created`;
    case "task_assigned":
      return `Task ${title} assigned to ${person(e.to_value)}`;
    case "task_status_changed":
      return `Task ${title}: ${label(TASK_STATUS_LABELS, e.from_value)} → ${label(TASK_STATUS_LABELS, e.to_value)}`;
    case "task_completed":
      return `Task ${title} completed`;
    case "installation_scheduled":
      return "Installation scheduled";
    case "installation_rescheduled":
      return "Installation rescheduled";
    case "installation_status_changed":
      return `Installation: ${label(INSTALLATION_STATUS_LABELS, e.from_value)} → ${label(INSTALLATION_STATUS_LABELS, e.to_value)}`;
    case "installation_team_changed":
      return typeof e.details.added === "string" ? `${person(e.details.added)} added to the installation team` : `${person(String(e.details.removed))} removed from the installation team`;
    default:
      return e.event_type;
  }
}

export function ProductionHistory({ events, names }: { events: ProductionEvent[]; names: Map<string, string> }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">No history yet.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {events.map((e) => (
        <li key={e.id}>
          {describe(e, names)}
          <span className="block text-xs text-muted-foreground">
            {formatDateTime(e.created_at)} · {personName(e.actor)}
          </span>
        </li>
      ))}
    </ul>
  );
}
