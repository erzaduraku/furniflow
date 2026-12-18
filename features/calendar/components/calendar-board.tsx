"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GripVertical } from "lucide-react";

import { cn } from "@/lib/utils";

import { moveAppointment } from "../actions";
import { CALENDAR_LABELS as L } from "../labels";
import type { CalendarEvent } from "../types";
import { AppointmentSheet, type SheetState } from "./appointment-sheet";

export type EventView = CalendarEvent & { dayKey: string; time: string; durationMinutes: number };
export type DayView = { key: string; label: string; shortLabel: string; isToday: boolean; inMonth: boolean; optional?: boolean };

const KIND_TAG: Record<string, string> = {
  measurement: "bg-measure-soft text-measure",
  meeting: "bg-attention-soft text-attention-foreground",
  installation: "bg-success-soft text-success",
};

type Props = {
  view: "week" | "month" | "list";
  days: DayView[];
  events: EventView[];
  editable: "all" | string[];
  staff: { id: string; name: string }[];
  initialSheet: SheetState | null;
};

export function CalendarBoard({ view, days, events, editable, staff, initialSheet }: Props) {
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetState | null>(initialSheet);
  const [message, setMessage] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const canEdit = (projectId: string) => editable === "all" || editable.includes(projectId);
  const canAddAny = editable === "all" || editable.length > 0;
  const byDay = new Map<string, EventView[]>();
  for (const event of events) {
    if (event.status === "cancelled") continue;
    const list = byDay.get(event.dayKey) ?? [];
    list.push(event);
    byDay.set(event.dayKey, list);
  }

  function openEdit(event: EventView) {
    setSheet({
      mode: "edit",
      id: event.id,
      project: { id: event.projectId, name: event.projectName, code: "" },
      kind: event.kind,
      date: event.dayKey,
      time: event.time,
      durationMinutes: event.durationMinutes,
      assigneeId: event.assigneeId ?? "",
      notes: event.notes ?? "",
      status: event.status,
    });
  }

  function drop(dayKey: string) {
    const id = dragging;
    setDragging(null);
    setDropTarget(null);
    const event = events.find((item) => item.id === id);
    if (!id || !event || event.dayKey === dayKey) return;
    startTransition(async () => {
      const result = await moveAppointment(id, dayKey);
      setMessage(result.ok ? L.moved : result.error || L.moveFailed);
      if (result.ok) router.refresh();
    });
  }

  function EventCard({ event, compact = false }: { event: EventView; compact?: boolean }) {
    const tag = <span className={cn("w-fit rounded-full px-2 py-0.5 text-xs font-semibold", KIND_TAG[event.kind])}>{event.source === "installation" ? L.installationFromOrder : (L.kinds[event.kind] ?? event.kind)}</span>;
    const text = (
      <span className={cn("block font-semibold", compact ? "truncate text-xs" : "text-sm")}>
        {event.time} · {event.projectName}
      </span>
    );
    const base = cn("flex w-full flex-col gap-1 rounded-xl border bg-card text-left hover:border-primary", compact ? "p-1.5" : "min-h-11 p-3", event.status === "done" && "opacity-60");
    if (event.source === "installation") {
      return (
        <Link href={event.orderId ? `/production/${event.orderId}` : `/projects/${event.projectId}`} className={base}>
          {!compact && tag}
          {text}
        </Link>
      );
    }
    const draggable = canEdit(event.projectId) && view !== "list";
    return (
      <button
        type="button"
        draggable={draggable}
        onDragStart={(drag) => {
          drag.dataTransfer.effectAllowed = "move";
          drag.dataTransfer.setData("text/plain", event.id);
          setDragging(event.id);
        }}
        onDragEnd={() => {
          setDragging(null);
          setDropTarget(null);
        }}
        onClick={() => (canEdit(event.projectId) ? openEdit(event) : router.push(`/projects/${event.projectId}`))}
        title={draggable ? L.dragHint : undefined}
        className={cn(base, draggable && "cursor-grab active:cursor-grabbing", dragging === event.id && "opacity-50")}
      >
        <span className="flex items-center justify-between gap-1">
          {!compact && tag}
          {draggable && !compact && <GripVertical className="size-4 text-muted-foreground" aria-hidden />}
        </span>
        {text}
      </button>
    );
  }

  function dropProps(dayKey: string) {
    return {
      onDragOver: (drag: React.DragEvent) => {
        if (!dragging) return;
        drag.preventDefault();
        setDropTarget(dayKey);
      },
      onDragLeave: () => setDropTarget((current) => (current === dayKey ? null : current)),
      onDrop: (drag: React.DragEvent) => {
        drag.preventDefault();
        drop(dayKey);
      },
    };
  }

  const addButton = (day: DayView, compact = false) =>
    canAddAny && (
      <button
        type="button"
        aria-label={L.addFor(day.label)}
        onClick={() => setSheet({ mode: "new", date: day.key, project: null, kind: "measurement" })}
        className={cn(
          "rounded-xl border border-dashed border-input text-muted-foreground hover:border-primary hover:text-primary",
          compact ? "min-h-8 px-2 text-xs" : "min-h-11 text-[13px] font-medium",
        )}
      >
        {L.add}
      </button>
    );

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
      {message && <p className="text-sm font-medium text-primary" aria-hidden>{message}</p>}

      {view === "week" && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {days.filter((day) => !day.optional || dragging).map((day) => (
            <section
              key={day.key}
              aria-label={day.label}
              {...dropProps(day.key)}
              className={cn("flex min-w-[170px] flex-1 flex-col gap-2 rounded-xl p-1", dropTarget === day.key && "bg-accent ring-2 ring-primary")}
            >
              <h2 className={cn("rounded-[10px] px-2.5 py-2 text-sm font-semibold", day.isToday ? "bg-primary text-primary-foreground" : "bg-muted")}>
                {day.label}
                {day.isToday && L.todaySuffix}
              </h2>
              {(byDay.get(day.key) ?? []).map((event) => (
                <EventCard key={event.key} event={event} />
              ))}
              {addButton(day)}
            </section>
          ))}
        </div>
      )}

      {view === "month" && (
        <div className="overflow-x-auto rounded-[14px] border bg-card">
          <div className="grid min-w-[720px] grid-cols-7">
            {days.slice(0, 7).map((day) => (
              <div key={`head-${day.key}`} className="border-b px-2 py-2 text-xs font-semibold text-muted-foreground uppercase">
                {day.shortLabel}
              </div>
            ))}
            {days.map((day) => (
              <section
                key={day.key}
                aria-label={day.label}
                {...dropProps(day.key)}
                className={cn("flex min-h-28 flex-col gap-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0", !day.inMonth && "bg-muted/50", dropTarget === day.key && "bg-accent")}
              >
                <span className={cn("flex size-7 items-center justify-center rounded-full text-xs font-semibold", day.isToday && "bg-primary text-primary-foreground", !day.inMonth && "text-muted-foreground")}>
                  {day.key.slice(8).replace(/^0/, "")}
                </span>
                {(byDay.get(day.key) ?? []).slice(0, 3).map((event) => (
                  <EventCard key={event.key} event={event} compact />
                ))}
                {(byDay.get(day.key)?.length ?? 0) > 3 && (
                  <Link href={`/calendar?view=week&date=${day.key}`} className="text-xs font-medium text-primary hover:underline">
                    {L.more((byDay.get(day.key)?.length ?? 0) - 3)}
                  </Link>
                )}
                {addButton(day, true)}
              </section>
            ))}
          </div>
        </div>
      )}

      {view === "list" &&
        (days.length === 0 ? (
          <p className="rounded-[14px] border bg-card px-6 py-12 text-center text-sm text-muted-foreground">{L.listEmpty}</p>
        ) : (
          <div className="space-y-4">
            {days.map((day) => (
              <section key={day.key} aria-label={day.label} className="rounded-[14px] border bg-card p-4">
                <h2 className={cn("mb-2 text-sm font-semibold", day.isToday && "text-primary")}>
                  {day.label}
                  {day.isToday && L.todaySuffix}
                </h2>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(byDay.get(day.key) ?? []).map((event) => (
                    <EventCard key={event.key} event={event} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ))}

      <AppointmentSheet
        state={sheet}
        staff={staff}
        onClose={() => setSheet(null)}
        onSaved={() => {
          setSheet(null);
          router.refresh();
        }}
      />
    </>
  );
}
