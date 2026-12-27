import { z } from "zod";

import { optionalEmail, optionalPhone, optionalText, requiredText } from "./common";

export const CUSTOMER_TYPES = ["individual", "company"] as const;

// Fields without defaults, so partial updates never reset omitted values.
// `name` is the display name, derived from first/last name (also enforced by a DB trigger).
export const customerFields = z.object({
  customer_type: z.enum(CUSTOMER_TYPES),
  first_name: requiredText(100),
  last_name: requiredText(100),
  company_name: optionalText(200),
  email: optionalEmail,
  phone: optionalPhone,
  address_line1: optionalText(300),
  address_line2: optionalText(300),
  city: optionalText(120),
  postal_code: optionalText(20),
  country_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Përdor kodin e shtetit me dy shkronja, p.sh. XK.")
    .nullable()
    .optional(),
  internal_notes: optionalText(5000),
});

export function customerDisplayName(customer: { first_name: string; last_name: string }): string {
  return `${customer.first_name.trim()} ${customer.last_name.trim()}`.slice(0, 200);
}

export const customerInsertSchema = customerFields
  .extend({ customer_type: customerFields.shape.customer_type.default("individual") })
  .transform((customer) => ({ ...customer, name: customerDisplayName(customer) }));

export const customerUpdateSchema = customerFields.partial();

export type CustomerInsertInput = z.infer<typeof customerInsertSchema>;
export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;
