const priceFormat = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export { formatDate } from "@/features/customers/format";

export function formatPrice(value: number | null | undefined): string {
  return value == null ? "—" : priceFormat.format(value);
}

export function formatDateTime(value: string): string {
  return `${dateTimeFormat.format(new Date(value))} UTC`;
}

export function personName(person: { full_name: string | null; email: string } | null | undefined): string {
  if (!person) return "Unassigned";
  return person.full_name || person.email;
}
