// Calendar day arithmetic on "YYYY-MM-DD" keys (workshop-local days). Pure, tested.

const DAY_MS = 24 * 60 * 60 * 1000;

export function isDayKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(day: string, days: number): string {
  return new Date(new Date(`${day}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday */
export function weekdayIndex(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function mondayOf(day: string): string {
  return addDays(day, -weekdayIndex(day));
}

export function weekDays(day: string): string[] {
  const monday = mondayOf(day);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** Six weeks starting on the Monday on or before the 1st of the month. */
export function monthGrid(day: string): string[] {
  const first = `${day.slice(0, 7)}-01`;
  const start = mondayOf(first);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function addMonths(day: string, months: number): string {
  const [y, m] = day.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  return date.toISOString().slice(0, 10);
}

/** Moves a start/end pair to another day, keeping the local time of day and the duration (local = workshop zone). */
export function moveToDay(startLocalTime: string, durationMs: number, newDay: string, toIso: (day: string, time: string) => string | null): { startsAt: string; endsAt: string } | null {
  const startsAt = toIso(newDay, startLocalTime);
  if (!startsAt) return null;
  return { startsAt, endsAt: new Date(new Date(startsAt).getTime() + durationMs).toISOString() };
}
