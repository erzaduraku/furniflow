import { formatDate } from "@/features/customers/format";
import { formatDayMonthSq, formatTimeSq, localDayKey } from "@/lib/format/date-sq";
import { formatMoney } from "@/lib/money/decimal";

export { formatDate };

export function formatPrice(value: number | null | undefined): string {
  return value == null ? "—" : formatMoney(value.toFixed(2), "EUR");
}

/** "3 nëntor 2026, 10:05" in the workshop's time zone. */
export function formatDateTime(value: string): string {
  return `${formatDayMonthSq(value)} ${localDayKey(value).slice(0, 4)}, ${formatTimeSq(value)}`;
}

export function personName(person: { full_name: string | null; email: string } | null | undefined): string {
  if (!person) return "Pa përgjegjës";
  return person.full_name || person.email;
}
