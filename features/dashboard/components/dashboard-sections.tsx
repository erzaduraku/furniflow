import Link from "next/link";

import { JourneyBar } from "@/features/projects/components/journey-bar";
import { NEXT_STEP_TONE } from "@/features/projects/components/project-overview-table";
import { currentStepLabel } from "@/features/projects/journey";
import { JOURNEY_LABELS } from "@/features/projects/labels";
import type { ProjectOverview } from "@/features/projects/queries/overview-queries";
import { formatDateSq } from "@/lib/format/date-sq";
import { cn } from "@/lib/utils";

import { DASHBOARD_LABELS as L } from "../labels";
import type { AwaitingApproval, UpcomingEvent, WorkshopWeek } from "../queries";
import type { TodoItem, TodoKind } from "../todo";

const TAG: Record<TodoKind, string> = {
  changed: "bg-attention-soft text-attention-foreground",
  approved: "bg-success-soft text-success",
  quotation: "bg-attention-soft text-attention-foreground",
  request: "bg-info-soft text-info",
  measurement: "bg-measure-soft text-measure",
  expiring: "bg-attention-soft text-attention-foreground",
};

export function Panel({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="rounded-card border bg-card p-4.5">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <h2 id={id} className="font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Section without a card of its own: its items are the cards. */
export function OpenSection({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-2.5 flex min-h-7 items-center justify-between gap-3">
        <h2 id={id} className="text-lg leading-tight font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function TodoList({ items }: { items: TodoItem[] }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{L.todoEmpty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.key} >
          <Link href={item.href} className="flex min-h-13 flex-col gap-2 rounded-card border bg-card px-4 py-3.5 hover:border-primary sm:flex-row sm:items-center sm:gap-3.5">
            <span className={cn("min-w-21 shrink-0 self-start rounded-full px-2.5 py-1 text-center text-xs font-semibold sm:self-auto", TAG[item.kind])}>{L.tags[item.kind]}</span>
            <span className="min-w-0 flex-1 text-[15px]">{item.sentence}</span>
            <span className="shrink-0 text-sm font-semibold text-primary">{item.action} →</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ActiveProjectCards({ projects }: { projects: ProjectOverview[] }) {
  if (projects.length === 0) return <p className="text-sm text-muted-foreground">{L.activeEmpty}</p>;
  return (
    <div className="space-y-3">
      <ul className="grid gap-3 sm:grid-cols-2">
        {projects.map((project) => (
          <li key={project.id}>
            <Link href={`/projects/${project.id}`} className="flex h-full flex-col gap-2.5 rounded-card border bg-card p-4 hover:border-primary">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-semibold">{project.name}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground">
                  {currentStepLabel(project.journey) ?? (project.journey.cancelled ? JOURNEY_LABELS.cancelled : JOURNEY_LABELS.done)}
                </span>
              </span>
              <span className="line-clamp-1 text-[13px] text-muted-foreground">
                {project.description || [project.customer?.name, project.code].filter(Boolean).join(" · ")}
              </span>
              <JourneyBar journey={project.journey} className="max-w-none" />
              <span className={cn("text-[13px]", NEXT_STEP_TONE[project.nextStep.tone])}>{project.nextStep.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-[13px] leading-snug text-muted-foreground">{L.journeyHint}</p>
    </div>
  );
}

export function WorkshopSummary({ week }: { week: WorkshopWeek }) {
  const total = week.groups.reduce((sum, group) => sum + group.count, 0);
  return (
    <div className="space-y-3">
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">{L.workshopEmpty}</p>
      ) : (
        <dl className="divide-y divide-line-soft border-b border-line-soft text-sm">
          {week.groups.map((group) => (
            <div key={group.key} className="flex items-center justify-between py-2">
              <dt>{group.label}</dt>
              <dd className="font-semibold tabular-nums">{group.count}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-[13px] text-muted-foreground">
        {week.nextInstallation ? (
          <Link href={`/projects/${week.nextInstallation.projectId}`} className="inline-flex min-h-11 items-center hover:underline">
            {L.nextInstallation}: {week.nextInstallation.projectName} · {week.nextInstallation.when}
          </Link>
        ) : (
          L.noInstallation
        )}
      </p>
    </div>
  );
}

export function UpcomingList({ events }: { events: UpcomingEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">{L.calendarEmpty}</p>;
  return (
    <ul>
      {events.map((event) => (
        <li key={event.key}>
          <Link href={`/projects/${event.projectId}`} className="block min-h-11 content-center py-1 text-sm hover:underline">
            <span className="font-bold">{event.when}</span> · {L.eventKinds[event.kind]} · {event.projectName}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AwaitingList({ rows }: { rows: AwaitingApproval[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{L.awaitingEmpty}</p>;
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={row.projectId}>
          <Link href={`/projects/${row.projectId}/client`} className="flex min-h-12 flex-col justify-center py-2 hover:bg-accent/40">
            <span className="text-sm font-medium">{row.projectName}</span>
            <span className="text-xs text-muted-foreground">{L.awaitingRow(row.version, formatDateSq(row.publishedAt))}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
