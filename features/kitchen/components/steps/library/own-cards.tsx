"use client";

import { useState, useTransition } from "react";

import { designButton } from "@/components/layout/design";
import type { SavedComponent } from "@/lib/kitchen/saved-components";

import { useLibrary } from "../../../editor/library";
import { ADD_LABELS as L } from "../../../labels";
import { deleteOwnComponent } from "../../../own-actions";
import { CardBox } from "./card";

/** "Të miat": what the firm saved itself. */
export function OwnCard({ saved, view, onAdded }: { saved: SavedComponent; view: string | null; onAdded: () => void }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const remove = () =>
    start(async () => {
      const result = await deleteOwnComponent(saved.id).catch(() => ({ error: L.removeFailed }));
      if ("error" in result) return setError(result.error);
      useLibrary.setState((s) => ({ own: s.own?.filter((c) => c.id !== saved.id) ?? null }));
    });
  return (
    <CardBox card={{ kind: "saved", name: saved.name, saved }} view={view} onAdded={onAdded}>
      {asking ? (
        <div role="group" aria-label={L.remove(saved.name)} className="space-y-2 border-t p-2">
          <p className="text-[13px]">{L.removeAsk(saved.name)}</p>
          {error && (
            <p role="alert" className="text-[13px] text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={busy} onClick={remove} className={designButton("secondary", "h-11 px-3 text-destructive")}>
              {L.removeNow}
            </button>
            <button type="button" autoFocus disabled={busy} onClick={() => setAsking(false)} className={designButton("secondary", "h-11 px-3")}>
              {L.cancel}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" aria-label={L.remove(saved.name)} onClick={() => (setError(null), setAsking(true))} className="min-h-11 border-t text-[13px] text-ink-2 hover:text-destructive">
          {L.removeNow}
        </button>
      )}
    </CardBox>
  );
}
