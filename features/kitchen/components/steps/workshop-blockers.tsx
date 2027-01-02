"use client";

import type { Blocker } from "../../blockers";
import { DONE_LABELS } from "../../labels";

const L = DONE_LABELS.blockers;
const ACTION = "inline-flex min-h-11 items-center font-semibold text-primary underline";

type Props = { blockers: Blocker[]; projectId: string; isAdmin: boolean; toKitchen: () => void };

/** What is still missing for the cut list, each group with the place that fixes it. */
export function WorkshopBlockers({ blockers, projectId, isAdmin, toKitchen }: Props) {
  if (blockers.length === 0) return null;
  const hrefs = { hardware: "/admin/pricing", list: `/projects/${projectId}/manufacturing` };
  return (
    <ul className="space-y-1 border-t pt-2 text-[13px]">
      {blockers.map(({ text, fix }) => (
        <li key={`${fix}:${text}`} className="flex flex-wrap items-center gap-x-2">
          <span className="text-attention-foreground">{text}</span>
          {fix === "kitchen" ? (
            <button type="button" onClick={toKitchen} className={ACTION}>
              {L.fix[fix]}
            </button>
          ) : fix === "hardware" && !isAdmin ? (
            <span className="text-muted-foreground">{L.adminFixes}</span>
          ) : (
            <a href={hrefs[fix]} className={ACTION}>
              {L.fix[fix]}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
