import { z } from "zod";

import { optionalText, requiredText, uuidSchema } from "./common";

export const PROJECT_STATUSES = [
  "draft",
  "design",
  "review",
  "approved",
  "production",
  "completed",
  "cancelled",
] as const;

// Fields without defaults, so partial updates never reset omitted values.
const projectFields = z.object({
  customer_id: uuidSchema,
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{1,31}$/, "2–32 characters: letters, digits and hyphens."),
  name: requiredText(200),
  description: optionalText(5000),
  status: z.enum(PROJECT_STATUSES),
  site_address: optionalText(500),
});

export const projectInsertSchema = projectFields.extend({
  status: projectFields.shape.status.default("draft"),
});

/** Customer and code are fixed after creation (enforced by a database trigger for non-admins). */
export const projectUpdateSchema = projectFields.omit({ customer_id: true, code: true }).partial();

export type ProjectInsertInput = z.infer<typeof projectInsertSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;
