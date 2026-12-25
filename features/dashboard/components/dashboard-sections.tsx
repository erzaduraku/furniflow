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

const EVENT_TAG: Record<UpcomingEvent["kind"], string> = {
  measurement: "bg-measure-soft text-measure",
  meeting: "bg-info-soft text-info",
  installation: "bg-success-soft text-success",
};

export function Panel({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="rounded-[14px] border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={id} className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function TodoList({ items }: { items: TodoItem[] }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{L.todoEmpty}</p>;
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
          <span className={cn("w-fit shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", TAG[item.kind])}>{L.tags[item.kind]}</span>
          <p className="min-w-0 flex-1 text-sm">{item.sentence}</p>
          <Link href={item.href} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary hover:underline">
            {item.action} →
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
        <dl className="divide-y text-sm">
          {week.groups.map((group) => (
            <div key={group.key} className="flex items-center justify-between py-2">
              <dt>{group.label}</dt>
              <dd className="font-semibold tabular-nums">{group.count}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="rounded-xl bg-muted p-3 text-sm">
        <p className="text-xs text-muted-foreground">{L.nextInstallation}</p>
        {week.nextInstallation ? (
          <Link href={`/projects/${week.nextInstallation.projectId}`} className="font-medium hover:underline">
            {week.nextInstallation.projectName} · {week.nextInstallation.when}
          </Link>
        ) : (
          <p>{L.noInstallation}</p>
        )}
      </div>
    </div>
  );
}

export function UpcomingList({ events }: { events: UpcomingEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">{L.calendarEmpty}</p>;
  return (
    <ul className="space-y-2">
      {events.map((event) => (
        <li key={event.key}>
          <Link href={`/projects/${event.projectId}`} className="flex min-h-11 flex-col gap-1 rounded-xl border p-3 hover:border-primary">
            <span className={cn("w-fit rounded-full px-2 py-0.5 text-xs font-semibold", EVENT_TAG[event.kind])}>{L.eventKinds[event.kind]}</span>
            <span className="text-sm font-medium">{event.projectName}</span>
            <span className="text-xs text-muted-foreground">{event.when}</span>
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
