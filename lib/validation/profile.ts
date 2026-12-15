import { z } from "zod";

import { optionalPhone, optionalText } from "./common";

/** Fields a user may change on their own profile. Email, status and roles are not editable here. */
export const profileUpdateSchema = z.object({
  full_name: optionalText(200),
  phone: optionalPhone,
  avatar_url: z.url({ protocol: /^https$/ }).max(2048).nullable().optional(),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
