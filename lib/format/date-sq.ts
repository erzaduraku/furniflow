// Albanian date formatting in the workshop's time zone (same zone the database uses for notification texts).

export const APP_TIME_ZONE = "Europe/Belgrade";

// Own names: not every browser ships Albanian data for Intl, and server and browser must print the same text.
export const MONTHS_SQ = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"] as const;
const MONTHS_SHORT_SQ = ["jan", "shk", "mar", "pri", "maj", "qer", "korr", "gush", "sht", "tet", "nën", "dhj"] as const;
const WEEKDAYS_SQ = ["e diel", "e hënë", "e martë", "e mërkurë", "e enjte", "e premte", "e shtunë"] as const;

const timeOnly = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: APP_TIME_ZONE });
const ymd = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: APP_TIME_ZONE });

/** Year, month (0-11), day and weekday (0 = Sunday) in the workshop time zone. */
function localParts(value: string | Date) {
  const [year, month, day] = ymd.format(new Date(value)).split("-").map(Number);
  return { year, month: month - 1, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** "e enjte, 17 dhjetor" */
export function formatLongDay(value: string | Date): string {
  const { month, day, weekday } = localParts(value);
  return `${WEEKDAYS_SQ[weekday]}, ${day} ${MONTHS_SQ[month]}`;
}

/** "17 dhj" */
export function formatShortDaySq(value: string | Date): string {
  const { month, day } = localParts(value);
  return `${day} ${MONTHS_SHORT_SQ[month]}`;
}

/** "17 dhjetor" */
export function formatDayMonthSq(value: string | Date): string {
  const { month, day } = localParts(value);
  return `${day} ${MONTHS_SQ[month]}`;
}

/** "17.12.2026" */
export function formatDateSq(value: string | Date): string {
  const { year, month, day } = localParts(value);
  return `${String(day).padStart(2, "0")}.${String(month + 1).padStart(2, "0")}.${year}`;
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
