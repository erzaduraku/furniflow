"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

import { openClientLink } from "../actions/link-actions";
import { LINK_LABELS as L } from "../labels";

/** "Hap kuzhinën": the only thing that uses up a link. */
export function OpenLink({ token }: { token: string }) {
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string>();

  const open = async () => {
    setOpening(true);
    setProblem(undefined);
    try {
      let result = await openClientLink(token);
      if (!result.ok && result.reason === "signin") {
        // Signed in from the phone, not the server, so the hourly limit counts per phone.
        const { error } = await createClient().auth.signInAnonymously();
        if (!error) result = await openClientLink(token);
      }
      if (result.ok) return window.location.replace(`/portal/projects/${result.projectId}`);
      setProblem(result.reason === "signin" ? L.failed : L[result.reason]);
    } catch {
      setProblem(L.failed);
    }
    setOpening(false);
  };

  return (
    <div className="space-y-3">
      <Button className="h-[52px] w-full text-base" onClick={() => void open()} disabled={opening}>
        {opening && <Loader2 className="animate-spin" aria-hidden />}
        {opening ? L.opening : L.open}
      </Button>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
