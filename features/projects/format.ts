import { formatDate } from "@/features/customers/format";

const priceFormat = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "UTC" });

export { formatDate };

export function formatPrice(value: number | null | undefined): string {
  return value == null ? "—" : priceFormat.format(value);
}

export function formatDateTime(value: string): string {
  return `${formatDate(value)}, ${timeFormat.format(new Date(value))} UTC`;
}

export function personName(person: { full_name: string | null; email: string } | null | undefined): string {
  if (!person) return "Pa përgjegjës";
  return person.full_name || person.email;
}
