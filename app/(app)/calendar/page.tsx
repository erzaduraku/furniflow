import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";

import { CALENDAR_PLACEHOLDER } from "@/features/shell/labels";

export const metadata: Metadata = { title: CALENDAR_PLACEHOLDER.title };

// Placeholder until the calendar (week view, appointments) is built.
export default function CalendarPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{CALENDAR_PLACEHOLDER.title}</h1>
      <div className="flex flex-col items-center gap-3 rounded-[14px] border bg-card px-6 py-16 text-center">
        <CalendarDays className="size-8 text-muted-foreground" aria-hidden />
        <p className="max-w-sm text-sm text-muted-foreground">{CALENDAR_PLACEHOLDER.description}</p>
      </div>
    </section>
  );
}
