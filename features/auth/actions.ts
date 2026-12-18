"use server";

import { redirect } from "next/navigation";

import { LOGIN_PATH, getSafeRedirectPath } from "@/lib/auth/routes";
import { createClient } from "@/lib/supabase/server";
import { signInSchema } from "@/lib/validation/auth";

import { LOGIN_LABELS } from "./labels";

export type SignInState = {
  error?: string;
  fieldErrors?: Partial<Record<"email" | "password", string>>;
  email?: string;
};

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const emailValue = formData.get("email");
  const rawEmail = typeof emailValue === "string" ? emailValue.slice(0, 320) : "";

  if (!parsed.success) {
    const fieldErrors: SignInState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === "email" || field === "password") && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return { fieldErrors, email: rawEmail };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Same message for unknown email and wrong password, to avoid account enumeration.
    const message =
      error.status === 429
        ? LOGIN_LABELS.errorRateLimited
        : LOGIN_LABELS.errorInvalid;
    return { error: message, email: parsed.data.email };
  }

  redirect(getSafeRedirectPath(formData.get("next")));
}

export async function signOut(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(LOGIN_PATH);
}
