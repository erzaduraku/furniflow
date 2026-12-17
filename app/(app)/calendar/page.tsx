import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import type { SheetState } from "@/features/calendar/components/appointment-sheet";
import { CalendarBoard, type DayView, type EventView } from "@/features/calendar/components/calendar-board";
import { addDays, addMonths, isDayKey, monthGrid, weekDays } from "@/features/calendar/dates";
import { CALENDAR_LABELS as L } from "@/features/calendar/labels";
import { editableProjectIds, loadCalendarEvents } from "@/features/calendar/queries";
import { listAssignableStaff } from "@/features/projects/queries/project-queries";
import { STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { formatTimeSq, localDayKey, zonedLocalToIso } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: L.title };

const VIEWS = ["week", "month", "list"] as const;
type View = (typeof VIEWS)[number];
const LIST_DAYS = 42;

const dayLabel = new Intl.DateTimeFormat("sq-AL", { weekday: "long", day: "numeric", timeZone: "UTC" });
const dayLabelLong = new Intl.DateTimeFormat("sq-AL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const weekdayShort = new Intl.DateTimeFormat("sq-AL", { weekday: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("sq-AL", { month: "long", year: "numeric", timeZone: "UTC" });

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const utcDate = (day: string) => new Date(`${day}T12:00:00Z`);

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function href(view: View, date: string): string {
  return `/calendar?view=${view}&date=${date}`;
}

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const user = await requireUser(STAFF_ROLES);
  const raw = await searchParams;
  const viewParam = first(raw.view);
  const view: View = (VIEWS as readonly string[]).includes(viewParam) ? (viewParam as View) : "week";
  const today = localDayKey(new Date());
  const dateParam = first(raw.date);
  const date = isDayKey(dateParam) ? dateParam : today;

  const keys = view === "week" ? weekDays(date) : view === "month" ? monthGrid(date) : Array.from({ length: LIST_DAYS }, (_, index) => addDays(date, index));
  const fromIso = zonedLocalToIso(keys[0]!, "00:00")!;
  const toIso = zonedLocalToIso(addDays(keys[keys.length - 1]!, 1), "00:00")!;

  const supabase = await createClient();
  const isAdmin = user.roles.includes("admin");
  const [events, editable, staff] = await Promise.all([
    loadCalendarEvents(supabase, fromIso, toIso),
    editableProjectIds(supabase, user.id, isAdmin),
    listAssignableStaff(supabase),
  ]);

  const views: EventView[] = events.map((event) => ({
    ...event,
    dayKey: localDayKey(event.startsAt),
    time: formatTimeSq(event.startsAt),
    durationMinutes: Math.round((new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime()) / 60_000),
  }));
  const eventDays = new Set(views.filter((event) => event.status !== "cancelled").map((event) => event.dayKey));
  const month = date.slice(0, 7);
  const days: DayView[] = keys
    .filter((key) => view !== "list" || eventDays.has(key))
    .map((key, index) => ({
      key,
      label: capitalize((view === "list" ? dayLabelLong : dayLabel).format(utcDate(key))),
      shortLabel: weekdayShort.format(utcDate(key)),
      isToday: key === today,
      inMonth: key.slice(0, 7) === month,
      // Week shows Mon–Fri; an empty Saturday/Sunday appears only as a drop target while dragging.
      optional: view === "week" && index >= 5 && !eventDays.has(key),
    }));

  // "?add=<projectId>&kind=…" from the project hub opens the form for that project.
  let initialSheet: SheetState | null = null;
  const addParam = first(raw.add);
  if (uuidSchema.safeParse(addParam).success) {
    const { data: project } = await supabase.from("projects").select("id, name, code").eq("id", addParam).is("deleted_at", null).maybeSingle();
    const kindParam = first(raw.kind);
    const kind = kindParam === "meeting" || kindParam === "installation" ? kindParam : "measurement";
    if (project) initialSheet = { mode: "new", date: date < today ? today : date, project, kind };
  }

  const step = (direction: -1 | 1) =>
    view === "week" ? addDays(date, 7 * direction) : view === "month" ? addMonths(date, direction) : addDays(date, LIST_DAYS * direction);
  const title =
    view === "month"
      ? capitalize(monthLabel.format(utcDate(`${month}-15`)))
      : `${capitalize(dayLabelLong.format(utcDate(keys[0]!)))} – ${capitalize(dayLabelLong.format(utcDate(keys[keys.length - 1]!)))}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{L.title}</h1>
          <p className="text-[15px] text-muted-foreground">{L.subtitle}</p>
        </div>
        <nav aria-label={L.viewsLabel} className="flex gap-1 rounded-xl bg-muted p-1">
          {VIEWS.map((value) => (
            <Link
              key={value}
              href={href(value, date)}
              aria-current={value === view ? "page" : undefined}
              className={cn("flex min-h-11 items-center rounded-lg px-4 text-sm font-medium", value === view ? "bg-card shadow-sm" : "text-muted-foreground hover:bg-card/60")}
            >
              {L.views[value]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={href(view, step(-1))} aria-label={L.previous[view]} className={cn(buttonVariants({ variant: "outline" }), "size-11 rounded-xl bg-card")}>
          <ChevronLeft aria-hidden />
        </Link>
        <Link href={href(view, today)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl bg-card px-4")}>
          {L.today}
        </Link>
        <Link href={href(view, step(1))} aria-label={L.next[view]} className={cn(buttonVariants({ variant: "outline" }), "size-11 rounded-xl bg-card")}>
          <ChevronRight aria-hidden />
        </Link>
        <p className="ml-2 font-semibold" aria-live="polite">{title}</p>
      </div>

      <CalendarBoard key={`${view}-${date}`} view={view} days={days} events={views} editable={editable} staff={staff} initialSheet={initialSheet} />

      <p className="text-sm text-muted-foreground">{L.hint}</p>
    </div>
  );
}
