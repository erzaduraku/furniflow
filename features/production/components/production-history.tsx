import { formatDateTime, personName } from "@/features/projects/format";

import type { ProductionEvent } from "../queries/production-queries";
import { INSTALLATION_STATUS_LABELS, PRODUCTION_STATUS_LABELS, TASK_STATUS_LABELS } from "../status";

const label = (map: Record<string, string>, value: string | null) => (value ? (map[value] ?? value) : "—");

function describe(e: ProductionEvent, names: Map<string, string>): string {
  const person = (id: string | null) => (id ? (names.get(id) ?? "një punëtor") : "askush");
  const title = typeof e.details.title === "string" ? `“${e.details.title}”` : "pa titull";
  switch (e.event_type) {
    case "order_created":
      return `Porosia e prodhimit u krijua${e.details.source_project_version ? ` nga versioni i projektit ${String(e.details.source_project_version)}` : ""}`;
    case "status_changed":
      return `Faza: ${label(PRODUCTION_STATUS_LABELS, e.from_value)} → ${label(PRODUCTION_STATUS_LABELS, e.to_value)}`;
    case "order_assigned":
      return `Përgjegjësi i porosisë: ${person(e.to_value)}`;
    case "task_created":
      return `Detyra ${title} u krijua`;
    case "task_assigned":
      return `Përgjegjësi i detyrës ${title}: ${person(e.to_value)}`;
    case "task_status_changed":
      return `Detyra ${title}: ${label(TASK_STATUS_LABELS, e.from_value)} → ${label(TASK_STATUS_LABELS, e.to_value)}`;
    case "task_completed":
      return `Detyra ${title} u krye`;
    case "installation_scheduled":
      return "Montimi u caktua";
    case "installation_rescheduled":
      return "Montimi u zhvendos";
    case "installation_status_changed":
      return `Montimi: ${label(INSTALLATION_STATUS_LABELS, e.from_value)} → ${label(INSTALLATION_STATUS_LABELS, e.to_value)}`;
    case "installation_team_changed":
      return typeof e.details.added === "string" ? `${person(e.details.added)} u shtua në ekipin e montimit` : `${person(String(e.details.removed))} u hoq nga ekipi i montimit`;
    default:
      return "Ndryshim në porosi";
  }
}

export function ProductionHistory({ events, names }: { events: ProductionEvent[]; names: Map<string, string> }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Ende nuk ka histori.</p>;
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
