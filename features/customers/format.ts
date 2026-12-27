import { MONTHS_SQ } from "@/lib/format/date-sq";

/** "27 dhjetor 2026" (UTC) */
export function formatDate(value: string): string {
  const date = new Date(value);
  return `${date.getUTCDate()} ${MONTHS_SQ[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function fullName(customer: { first_name: string; last_name: string }): string {
  return `${customer.first_name} ${customer.last_name}`;
}
