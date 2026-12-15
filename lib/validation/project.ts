import { z } from "zod";

import { optionalText, requiredText, uuidSchema } from "./common";

export const PROJECT_STATUSES = [
  "draft",
  "designing",
  "waiting_for_client_approval",
  "approved",
  "in_production",
  "ready_for_installation",
  "installed",
  "completed",
  "cancelled",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_TYPES = [
  "kitchen",
  "wardrobe",
  "living_room",
  "bathroom",
  "bedroom",
  "office",
  "hallway",
  "custom_furniture",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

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
  project_type: z.enum(PROJECT_TYPES),
  assigned_to: uuidSchema.nullable(),
  site_address: optionalText(500),
});

export const projectInsertSchema = projectFields.extend({
  status: projectFields.shape.status.default("draft"),
  project_type: projectFields.shape.project_type.default("custom_furniture"),
  assigned_to: projectFields.shape.assigned_to.optional(),
});

/** Customer and code are fixed after creation (enforced by a database trigger for non-admins). */
export const projectUpdateSchema = projectFields.omit({ customer_id: true, code: true }).partial();

export type ProjectInsertInput = z.infer<typeof projectInsertSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;
