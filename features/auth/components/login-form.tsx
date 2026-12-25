"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { signIn, type SignInState } from "../actions";
import { LOGIN_LABELS } from "../labels";

const initialState: SignInState = {};

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(signIn, initialState);
  const [showForgot, setShowForgot] = useState(false);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next} />

      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-1.5">
        <Label className="text-[13px] font-semibold text-ink-2" htmlFor="email">{LOGIN_LABELS.email}</Label>
        <Input
          className="h-11.5 rounded-lg bg-card px-3 text-[15px] md:text-[15px]"
          id="email"
          placeholder={LOGIN_LABELS.emailPlaceholder}
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
        />
        {state.fieldErrors?.email && (
          <p id="email-error" className="text-sm text-destructive">
            {state.fieldErrors.email}
          </p>
        )}
      </div>

      <div className="grid gap-1.5">
        <Label className="text-[13px] font-semibold text-ink-2" htmlFor="password">{LOGIN_LABELS.password}</Label>
        <Input
          className="h-11.5 rounded-lg bg-card px-3 text-[15px] md:text-[15px]"
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={state.fieldErrors?.password ? "password-error" : undefined}
        />
        {state.fieldErrors?.password && (
          <p id="password-error" className="text-sm text-destructive">
            {state.fieldErrors.password}
          </p>
        )}
      </div>

      <Button type="submit" disabled={pending} className="h-13 w-full rounded-[12px] text-base font-semibold hover:bg-primary-hover">
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        {pending ? LOGIN_LABELS.submitting : LOGIN_LABELS.submit}
      </Button>

      <div className="text-center">
        <button
          type="button"
          aria-expanded={showForgot}
          aria-controls="forgot-help"
          onClick={() => setShowForgot((value) => !value)}
          className="min-h-11 text-sm text-primary underline underline-offset-2 hover:text-primary-hover"
        >
          {LOGIN_LABELS.forgot}
        </button>
        {showForgot && (
          <p id="forgot-help" className="text-sm text-muted-foreground">
            {LOGIN_LABELS.forgotHelp}
          </p>
        )}
      </div>
    </form>
  );
}
