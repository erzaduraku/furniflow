import { z } from "zod";

import { optionalEmail, optionalPhone, optionalText, requiredText } from "./common";

export const CUSTOMER_TYPES = ["individual", "company"] as const;

// Fields without defaults, so partial updates never reset omitted values.
const customerFields = z.object({
  customer_type: z.enum(CUSTOMER_TYPES),
  name: requiredText(200),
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
    .regex(/^[A-Z]{2}$/, "Use a two-letter ISO country code.")
    .nullable()
    .optional(),
  internal_notes: optionalText(5000),
});

export const customerInsertSchema = customerFields.extend({
  customer_type: customerFields.shape.customer_type.default("individual"),
});

export const customerUpdateSchema = customerFields.partial();

export type CustomerInsertInput = z.infer<typeof customerInsertSchema>;
export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;
