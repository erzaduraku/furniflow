import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Plus } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ActiveProjectCards, AwaitingList, Panel, TodoList, UpcomingList, WorkshopSummary } from "@/features/dashboard/components/dashboard-sections";
import { DASHBOARD_LABELS as L } from "@/features/dashboard/labels";
import { loadTodoInput, loadUpcomingEvents, loadWorkshopWeek } from "@/features/dashboard/queries";
import { buildTodoItems } from "@/features/dashboard/todo";
import { listActiveProjectOverviews } from "@/features/projects/queries/overview-queries";
import { hasAnyRole, STAFF_ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";
import { APP_TIME_ZONE, formatLongDay } from "@/lib/format/date-sq";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: L.pageTitle };

const ACTIVE_LIMIT = 6;

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-72" />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Skeleton className="h-96 rounded-[14px]" />
        <Skeleton className="h-96 rounded-[14px]" />
      </div>
    </div>
  );
}

async function Dashboard() {
  const user = await requireUser();
  if (!hasAnyRole(user.roles, STAFF_ROLES)) redirect("/portal");
  const isAdmin = user.roles.includes("admin");

  const supabase = await createClient();
  const now = new Date();
  const [todoInput, active, week, events] = await Promise.all([
    loadTodoInput(supabase, isAdmin, now),
    listActiveProjectOverviews(supabase, ACTIVE_LIMIT),
    loadWorkshopWeek(supabase, now),
    loadUpcomingEvents(supabase, now, 3),
  ]);
  const todo = buildTodoItems(todoInput);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: APP_TIME_ZONE }).format(now));
  const firstName = user.fullName?.trim().split(/\s+/)[0];

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {L.greeting(hour)}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            <span className="capitalize">{formatLongDay(now)}</span> · <span className="font-medium text-foreground">{L.waiting(todo.length)}</span>
          </p>
        </div>
        {isAdmin && (
          <Link href="/projects/new" className={cn(buttonVariants(), "h-[52px] rounded-xl px-6 text-base")}>
            <Plus aria-hidden />
            {L.newProject}
          </Link>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Panel id="todo" title={L.todoTitle}>
            <TodoList items={todo} />
          </Panel>
          <Panel
            id="active"
            title={L.activeTitle}
            action={
              <Link href="/projects" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
                {L.activeAll(active.total)}
              </Link>
            }
          >
            <ActiveProjectCards projects={active.projects} />
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel
            id="workshop"
            title={L.workshopTitle}
            action={<Link href="/production" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">{L.openWorkshop}</Link>}
          >
            <WorkshopSummary week={week} />
          </Panel>
          <Panel id="awaiting" title={L.awaitingTitle}>
            <AwaitingList rows={todoInput.awaitingApproval} />
          </Panel>
          <Panel
            id="calendar"
            title={L.calendarTitle}
            action={<Link href="/calendar" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">{L.openCalendar}</Link>}
          >
            <UpcomingList events={events} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
