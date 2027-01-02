"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { openProjectOffer } from "../actions/quotation-actions";
import { LIST_LABELS as L } from "../labels";

/**
 * Opens the project's offer, creating the draft first. The write happens here, after the page is really opened, so that
 * prefetching a link never creates anything.
 */
export function OpenOffer({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const started = useRef(false);

  const open = useCallback(async () => {
    try {
      const result = await openProjectOffer(projectId);
      if (result.ok) router.replace(`/quotations/${result.id}`);
      else setError(result.error);
    } catch {
      setError(L.openFailed);
    }
  }, [projectId, router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void open();
  }, [open]);

  return error ? (
    <div className="space-y-3">
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
      <Button
        onClick={() => {
          setError(undefined);
          void open();
        }}
      >
        {L.retry}
      </Button>
    </div>
  ) : (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {L.opening}
    </p>
  );
}
