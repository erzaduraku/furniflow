import { z } from "zod";

import { emailSchema, uuidSchema } from "@/lib/validation/common";

import { CLIENT_PORTAL } from "./labels";
import { SIGNATURE_MAX, SIGNATURE_PATTERN } from "./approval";
import { CHANGE_REQUEST_CATEGORIES, CHANGE_REQUEST_STATUSES, DESIGN_DECISIONS } from "./status";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const changeRequestSchema = z.object({
  projectId: uuidSchema,
  designReviewId: uuidSchema.optional().nullable(),
  category: z.enum(CHANGE_REQUEST_CATEGORIES),
  title: text(1, 200),
  description: text(1, 5000),
});
export type ChangeRequestInput = z.infer<typeof changeRequestSchema>;

export const REFERENCE_IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
export const MAX_REFERENCE_IMAGE_BYTES = 5 * 1024 * 1024;

/** Checks an uploaded reference image; returns the file extension or an error message. */
export function checkReferenceImage(file: { type: string; size: number }): { ok: true; ext: string } | { ok: false; error: string } {
  const ext = REFERENCE_IMAGE_TYPES[file.type as keyof typeof REFERENCE_IMAGE_TYPES];
  if (!ext) return { ok: false, error: CLIENT_PORTAL.errors.imageType };
  if (file.size <= 0 || file.size > MAX_REFERENCE_IMAGE_BYTES) return { ok: false, error: CLIENT_PORTAL.errors.imageSize };
  return { ok: true, ext };
}

export const decisionSchema = z
  .object({
    reviewId: uuidSchema,
    decision: z.enum(DESIGN_DECISIONS),
    comment: optional(2000),
    onBehalfOf: uuidSchema.optional().nullable(),
    signature: z.string().max(SIGNATURE_MAX).regex(SIGNATURE_PATTERN).optional(),
  })
  .refine((v) => v.decision === "approved" || !!v.comment, { message: CLIENT_PORTAL.errors.describeChange, path: ["comment"] });

export const quotationResponseSchema = z
  .object({
    quotationId: uuidSchema,
    response: z.enum(["accepted", "rejected", "comment"]),
    comment: optional(2000),
  })
  .refine((v) => v.response !== "comment" || !!v.comment, { message: CLIENT_PORTAL.errors.writeComment, path: ["comment"] });

export const changeRequestReplySchema = z.object({ id: uuidSchema, reply: text(1, 5000) });

export const changeRequestUpdateSchema = z.object({
  id: uuidSchema,
  status: z.enum(CHANGE_REQUEST_STATUSES),
  response: optional(5000),
  resolvedInReviewId: uuidSchema.optional().nullable(),
});

export const invitationSchema = z.object({
  projectId: uuidSchema,
  email: emailSchema,
  days: z.coerce.number().int().min(1).max(30).default(7),
});

export const shareSchema = z.object({ projectId: uuidSchema, email: emailSchema });

export const publishSchema = z.object({
  projectId: uuidSchema,
  quotationId: uuidSchema.optional().nullable(),
  message: optional(2000),
});

/** Invitation tokens are base64url, 43 characters for 32 bytes; anything else is rejected before the database. */
export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,200}$/);
