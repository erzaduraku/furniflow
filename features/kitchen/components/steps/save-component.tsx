"use client";

import { useId, useState, useTransition, type FormEvent } from "react";

import { designButton } from "@/components/layout/design";
import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { itemsToSave, SAVED_MAX } from "@/lib/kitchen/saved-components";

import { useLibrary } from "../../editor/library";
import { useTools } from "../../editor/tools-store";
import { ADD_LABELS as L } from "../../labels";
import { saveOwnComponent } from "../../own-actions";

/** "Ruaje si komponent": the chosen cabinets go to "Të miat" of the firm. */
export function SaveComponent({ layout, ids, name }: { layout: LayoutDocument; ids: readonly string[]; name: string | null }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const own = useLibrary((s) => s.own);
  if (own === null) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = draft?.trim();
    const ctx = useLayoutEditor.getState().room;
    const items = ctx && itemsToSave(ctx, layout, ids);
    if (!title) return;
    if (!items?.length) return setError(L.oneWall);
    if (items.length > SAVED_MAX) return setError(L.tooMany(SAVED_MAX));
    start(async () => {
      const result = await saveOwnComponent(title, items).catch(() => ({ error: L.saveFailed }));
      if ("error" in result) return setError(result.error);
      const list = [...(useLibrary.getState().own ?? []), { id: result.id, name: title, items }];
      useLibrary.setState({ own: list.sort((a, b) => a.name.localeCompare(b.name, "sq")) });
      useTools.setState({ message: { text: L.saved(title), tone: "info" } });
      setDraft(null);
    });
  };

  if (draft === null)
    return (
      <button type="button" onClick={() => (setError(null), setDraft(name ?? ""))} className={designButton("secondary", "self-start px-4")}>
        {L.save}
      </button>
    );
  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border p-3">
      <label htmlFor={id} className="block text-[13px] font-semibold text-ink-2">
        {L.saveName}
      </label>
      <input
        id={id}
        autoFocus
        autoComplete="off"
        maxLength={80}
        value={draft}
        aria-describedby={`${id}-hint`}
        onChange={(e) => (setDraft(e.target.value), setError(null))}
        onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
        className="h-11 w-full rounded-lg border border-line-strong bg-card px-3 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      />
      <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
        {L.saveHint}
      </p>
      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving || !draft.trim()} className={designButton("primary", "h-11")}>
          {L.saveNow}
        </button>
        <button type="button" disabled={saving} onClick={() => setDraft(null)} className={designButton("secondary", "h-11")}>
          {L.cancel}
        </button>
      </div>
    </form>
  );
}
