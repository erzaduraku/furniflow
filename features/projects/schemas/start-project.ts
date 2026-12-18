import { z } from "zod";

import { NEW_PROJECT_LABELS } from "../labels";

export const START_PROJECT_TYPES = ["kitchen", "wardrobe", "bedroom", "living_room", "bathroom", "custom_furniture"] as const;

const errors = NEW_PROJECT_LABELS.errors;
const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

export const startProjectSchema = z
  .object({
    customerId: z.uuid().nullable(),
    firstName: optionalText(100),
    lastName: optionalText(100),
    phone: optionalText(50),
    projectType: z.enum(START_PROJECT_TYPES, { error: errors.type }),
    address: z.string().trim().min(1, errors.address).max(1000),
    measurementDate: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional().default(""),
    measurementTime: z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/)]).optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (!value.customerId) {
      if (!value.firstName) ctx.addIssue({ code: "custom", path: ["firstName"], message: errors.firstName });
      if (!value.lastName) ctx.addIssue({ code: "custom", path: ["lastName"], message: errors.lastName });
      if (value.phone.length < 3) ctx.addIssue({ code: "custom", path: ["phone"], message: errors.phone });
    }
    if (value.measurementDate && !value.measurementTime) {
      ctx.addIssue({ code: "custom", path: ["measurementTime"], message: errors.time });
    }
  });

export type StartProjectInput = z.input<typeof startProjectSchema>;
export type StartProjectField = "customerId" | "firstName" | "lastName" | "phone" | "projectType" | "address" | "measurementDate" | "measurementTime";
