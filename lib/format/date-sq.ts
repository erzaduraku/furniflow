// Albanian date formatting in the workshop's time zone (same zone the database uses for notification texts).

export const APP_TIME_ZONE = "Europe/Belgrade";

const longDay = new Intl.DateTimeFormat("sq-AL", { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIME_ZONE });
const dateOnly = new Intl.DateTimeFormat("sq-AL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: APP_TIME_ZONE });
const shortDay = new Intl.DateTimeFormat("sq-AL", { day: "numeric", month: "short", timeZone: APP_TIME_ZONE });
const dayMonth = new Intl.DateTimeFormat("sq-AL", { day: "numeric", month: "long", timeZone: APP_TIME_ZONE });
const timeOnly = new Intl.DateTimeFormat("sq-AL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: APP_TIME_ZONE });
const ymd = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: APP_TIME_ZONE });

/** "e enjte, 17 dhjetor" */
export function formatLongDay(value: string | Date): string {
  return longDay.format(new Date(value));
}

/** "17 dhj" */
export function formatShortDaySq(value: string | Date): string {
  return shortDay.format(new Date(value));
}

/** "17 dhjetor" */
export function formatDayMonthSq(value: string | Date): string {
  return dayMonth.format(new Date(value));
}

/** "17.12.2026" */
export function formatDateSq(value: string | Date): string {
  return dateOnly.format(new Date(value)).replace(/\//g, ".");
}

/** "17.12.2026 · 10:00" */
export function formatDateTimeSq(value: string | Date): string {
  const date = new Date(value);
  return `${formatDateSq(date)} · ${timeOnly.format(date)}`;
}

/** "10:00" */
export function formatTimeSq(value: string | Date): string {
  return timeOnly.format(new Date(value));
}

/** Calendar day "2026-12-17" in the workshop time zone. */
export function localDayKey(value: string | Date): string {
  return ymd.format(new Date(value));
}

/** Converts a wall-clock date ("2026-12-22") and time ("10:00") in the workshop time zone to an ISO instant. */
export function zonedLocalToIso(date: string, time: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match || !clock) return null;
  const [, y, mo, d] = match.map(Number) as [number, number, number, number];
  const [, h, mi] = clock.map(Number) as [number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Offset of the zone at that instant; applied twice to settle across DST changes.
  const offsetAt = (instant: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
        .formatToParts(new Date(instant))
        .map((part) => [part.type, part.value]),
    );
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute)) - instant;
  };
  let instant = guess - offsetAt(guess);
  instant = guess - offsetAt(instant);
  const result = new Date(instant);
  return Number.isNaN(result.getTime()) ? null : result.toISOString();
}
