"use client";

import { useState } from "react";

import { designButton } from "@/components/layout/design";

import { TOOL_LABELS as L } from "../../labels";

const SEEN_KEY = "kitchen:hints:rregullo";

function wasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return true;
  }
}

/** Three hints on the first visit; one click closes them for good in this browser. The step is only rendered in the browser. */
export function AdjustHints() {
  const [seen, setSeen] = useState(wasSeen);
  if (seen) return null;
  const close = () => {
    setSeen(true);
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage blocked: they come back next time.
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-accent px-4 py-3 text-sm">
      <div>
        <p className="font-semibold text-primary">{L.hintsTitle}</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          {L.hints.map((hint) => (
            <li key={hint}>{hint}</li>
          ))}
        </ol>
      </div>
      <button type="button" onClick={close} className={designButton("primary", "h-11")}>
        {L.hintsClose}
      </button>
    </div>
  );
}
