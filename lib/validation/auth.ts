import { z } from "zod";

import { LOGIN_LABELS } from "@/features/auth/labels";

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email(LOGIN_LABELS.emailInvalid)),
  password: z.string().min(1, LOGIN_LABELS.passwordRequired).max(256, LOGIN_LABELS.passwordTooLong),
});

export type SignInInput = z.infer<typeof signInSchema>;
