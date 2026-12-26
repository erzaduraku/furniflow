"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Search } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { createAppointment, deleteAppointment, searchCalendarProjects, updateAppointment, type ProjectOption } from "../actions";
import { CALENDAR_LABELS } from "../labels";

const F = CALENDAR_LABELS.form;
const INPUT = "h-12 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:text-sm";
const KINDS = ["measurement", "meeting", "installation"] as const;
const STATUSES = ["scheduled", "done", "cancelled"] as const;

export type SheetState =
  | { mode: "new"; date: string; project: ProjectOption | null; kind: (typeof KINDS)[number] }
  | {
      mode: "edit";
      id: string;
      project: ProjectOption;
      kind: string;
      date: string;
      time: string;
      durationMinutes: number;
      assigneeId: string;
      notes: string;
      status: string;
    };

function ProjectPicker({ value, onChange }: { value: ProjectOption | null; onChange: (project: ProjectOption | null) => void }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ProjectOption[]>([]);
  const [pending, startTransition] = useTransition();
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => startTransition(async () => setHits(await searchCalendarProjects(trimmed))), 250);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-primary bg-accent p-3">
        <span className="min-w-0">
          <span className="block truncate font-medium">{value.name}</span>
          <span className="block text-xs text-muted-foreground">{value.code}</span>
        </span>
        <button type="button" onClick={() => onChange(null)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-lg bg-card")}>
          {F.changeProject}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          id="appointment-project"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={F.projectSearch}
          autoComplete="off"
          className={cn(INPUT, "pl-9")}
        />
      </div>
      {trimmed.length >= 2 && (
        <div aria-live="polite">
          {pending ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
          ) : hits.length === 0 ? (
            <p className="text-sm text-muted-foreground">{F.projectNone}</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button type="button" onClick={() => onChange(hit)} className="flex min-h-12 w-full flex-col justify-center px-3 py-2 text-left hover:bg-accent">
                    <span className="font-medium">{hit.name}</span>
                    <span className="text-xs text-muted-foreground">{hit.code}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

type Props = {
  state: SheetState | null;
  staff: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (message?: string) => void;
};

export function AppointmentSheet({ state, staff, onClose, onSaved }: Props) {
  return (
    <Sheet open={state !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {state && <AppointmentForm key={state.mode === "edit" ? state.id : `${state.date}-${state.project?.id ?? ""}`} state={state} staff={staff} onSaved={onSaved} />}
      </SheetContent>
    </Sheet>
  );
}

function AppointmentForm({ state, staff, onSaved }: { state: SheetState; staff: Props["staff"]; onSaved: Props["onSaved"] }) {
  const editing = state.mode === "edit";
  const [project, setProject] = useState<ProjectOption | null>(state.project);
  const [kind, setKind] = useState<string>(state.kind);
  const [date, setDate] = useState(state.date);
  const [time, setTime] = useState(editing ? state.time : "09:00");
  const [duration, setDuration] = useState(String(editing ? state.durationMinutes : 60));
  const [assigneeId, setAssigneeId] = useState(editing ? state.assigneeId : "");
  const [notes, setNotes] = useState(editing ? state.notes : "");
  const [status, setStatus] = useState(editing ? state.status : "scheduled");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!project) {
      setError(CALENDAR_LABELS.errors.project);
      return;
    }
    const input = {
      projectId: project.id,
      kind: kind as (typeof KINDS)[number],
      date,
      time,
      durationMinutes: Number(duration),
      assigneeId,
      notes,
      status: status as (typeof STATUSES)[number],
    };
    startTransition(async () => {
      const result = editing ? await updateAppointment(state.id, input) : await createAppointment(input);
      if (result.ok) onSaved();
      else setError(result.error);
    });
  }

  function remove() {
    if (!editing || !window.confirm(F.confirmDelete)) return;
    startTransition(async () => {
      const result = await deleteAppointment(state.id);
      if (result.ok) onSaved();
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 p-4">
      <SheetHeader className="p-0">
        <SheetTitle className="text-lg">{editing ? F.editTitle : F.newTitle}</SheetTitle>
        <SheetDescription>{F.clientNotified}</SheetDescription>
      </SheetHeader>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div>
        <label htmlFor="appointment-project" className="mb-1 block text-sm font-medium">{F.project}</label>
        {editing ? (
          <Link href={`/projects/${state.project.id}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
            {state.project.name} · {F.openProject}
          </Link>
        ) : (
          <ProjectPicker value={project} onChange={setProject} />
        )}
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">{F.kind}</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((value) => (
            <label
              key={value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center rounded-lg border px-3 text-sm font-medium has-focus-visible:ring-3 has-focus-visible:ring-ring/30",
                kind === value && "border-primary bg-accent text-accent-foreground",
              )}
            >
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
              {CALENDAR_LABELS.kinds[value]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="appointment-date" className="mb-1 block text-sm font-medium">{F.date}</label>
          <input id="appointment-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="appointment-time" className="mb-1 block text-sm font-medium">{F.time}</label>
          <input id="appointment-time" type="time" step={900} required value={time} onChange={(event) => setTime(event.target.value)} className={INPUT} />
        </div>
      </div>
      <div>
        <label htmlFor="appointment-duration" className="mb-1 block text-sm font-medium">{F.duration}</label>
        <input id="appointment-duration" type="number" min={15} max={480} step={15} value={duration} onChange={(event) => setDuration(event.target.value)} className={INPUT} />
      </div>
      <div>
        <label htmlFor="appointment-assignee" className="mb-1 block text-sm font-medium">{F.assignee}</label>
        <select id="appointment-assignee" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} className={INPUT}>
          <option value="">{F.assigneeNone}</option>
          {staff.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </div>
      {editing && (
        <div>
          <label htmlFor="appointment-status" className="mb-1 block text-sm font-medium">{F.status}</label>
          <select id="appointment-status" value={status} onChange={(event) => setStatus(event.target.value)} className={INPUT}>
            {STATUSES.map((value) => (
              <option key={value} value={value}>{F.statuses[value]}</option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="appointment-notes" className="mb-1 block text-sm font-medium">{F.notes}</label>
        <textarea
          id="appointment-notes"
          rows={3}
          maxLength={2000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="w-full rounded-lg border border-input bg-card p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:text-sm"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={cn(buttonVariants(), "h-12 flex-1 rounded-lg text-base")}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? F.saving : F.save}
        </button>
        {editing && (
          <button type="button" onClick={remove} disabled={pending} className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-lg bg-card text-destructive")}>
            {F.delete}
          </button>
        )}
      </div>
    </form>
  );
}
