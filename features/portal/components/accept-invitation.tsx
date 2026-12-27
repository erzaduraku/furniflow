"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { acceptInvitation } from "../actions/portal-actions";
import { CLIENT_PORTAL } from "../labels";

const L = CLIENT_PORTAL.invitation;

export function AcceptInvitation({ token, email }: { token: string; email: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  const accept = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await acceptInvitation(token);
      if (!result.ok) return setError(result.error);
      router.replace(`/portal/projects/${result.projectId}`);
    });

  return (
    <div className="space-y-4 text-center">
      {email && (
        <p className="text-sm text-muted-foreground">
          {L.signedInAs} <span className="font-medium text-foreground">{email}</span>. {L.sameEmail}
        </p>
      )}
      <Button className="w-full" onClick={accept} disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden />} {L.accept}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
