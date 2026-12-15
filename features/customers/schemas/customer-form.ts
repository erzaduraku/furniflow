import type { z } from "zod";

import { customerDisplayName, customerFields } from "@/lib/validation/customer";

/** Fields editable in the customer form. Shared by the client form and the Server Actions. */
export const customerFormSchema = customerFields.pick({
  first_name: true,
  last_name: true,
  email: true,
  phone: true,
  address_line1: true,
  city: true,
  internal_notes: true,
});

export type CustomerFormInput = z.input<typeof customerFormSchema>;
export type CustomerFormValues = z.output<typeof customerFormSchema>;
export type CustomerFormField = keyof CustomerFormValues;

export const CUSTOMER_FORM_FIELDS = Object.keys(customerFormSchema.shape) as CustomerFormField[];

/** Row for `customers` insert; `name` is also derived by a database trigger. */
export function toCustomerInsert(values: CustomerFormValues) {
  return { ...values, name: customerDisplayName(values) };
}
