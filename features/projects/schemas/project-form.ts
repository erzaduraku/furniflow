import { z } from "zod";

import { optionalText, requiredText, uuidSchema } from "@/lib/validation/common";
import { PROJECT_STATUSES, PROJECT_TYPES } from "@/lib/validation/project";

const MAX_PRICE = 9_999_999_999.99;

/** Money typed as text ("1250", "1250.50" or "1250,50"); empty means no value. */
export const priceInput = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{1,10}([.,]\d{1,2})?$/.test(value), "Shkruaj një shumë si 1250 ose 1250,50.")
  .transform((value) => (value === "" ? null : Number(value.replace(",", "."))))
  .refine((value) => value === null || value <= MAX_PRICE, "Shuma është shumë e madhe.");

/** Select value: empty string means "not assigned". */
const optionalUuid = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(uuidSchema.nullable());

/**
 * Fields of the project form. Shared by the client form and the Server Actions, which
 * re-validate the raw form values. `actual_price` is only used for admins.
 */
export const projectFormSchema = z.object({
  name: requiredText(200),
  customer_id: z.string().trim().min(1, "Zgjidh një klient.").pipe(uuidSchema),
  description: optionalText(5000),
  project_type: z.enum(PROJECT_TYPES, "Zgjidh llojin e projektit."),
  status: z.enum(PROJECT_STATUSES, "Zgjidh statusin."),
  assigned_to: optionalUuid,
  estimated_price: priceInput,
  actual_price: priceInput,
  internal_notes: optionalText(5000),
  change_note: optionalText(500),
});

export type ProjectFormInput = z.input<typeof projectFormSchema>;
export type ProjectFormValues = z.output<typeof projectFormSchema>;
export type ProjectFormField = keyof ProjectFormValues;

/** Form defaults: every field is a string in the form. */
export type ProjectFormDefaults = Partial<Record<ProjectFormField, string>>;

export function priceToInput(value: number | null | undefined): string {
  return value == null ? "" : String(value);
}
