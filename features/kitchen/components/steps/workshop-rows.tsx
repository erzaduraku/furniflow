"use client";

import { useEffect, useState } from "react";

import { prepareWorkshopData, type WorkshopData } from "@/features/manufacturing/actions/manufacturing-actions";

import type { WorkshopRow } from "../../blockers";
import { DONE_LABELS } from "../../labels";
import { flushKitchen } from "../../saving";

const L = DONE_LABELS;
const B = DONE_LABELS.blockers;
const ACTION = "inline-flex min-h-11 items-center font-semibold text-primary underline";

type Props = { projectId: string; isAdmin: boolean; toKitchen: () => void };

/**
 * The three rows of the workshop data, from what is saved: the changes are saved first, then the server calculates and
 * stores the result when the design changed.
 */
export function WorkshopRows({ projectId, isAdmin, toKitchen }: Props) {
  const [data, setData] = useState<WorkshopData | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      let result: WorkshopData;
      try {
        result = (await flushKitchen()) ? await prepareWorkshopData(projectId) : { ok: false, error: L.sendFailed };
      } catch {
        result = { ok: false, error: L.workshopFailed };
      }
      if (alive) setData(result);
    })();
    return () => {
      alive = false;
    };
  }, [projectId]);

  if (data && !data.ok) {
    return (
      <p role="alert" className="text-[13px] text-destructive">
        {data.error}
      </p>
    );
  }
  const hrefs = { hardware: "/admin/pricing", list: `/projects/${projectId}/manufacturing` };
  return (
    <ul className="space-y-1">
      {(Object.keys(L.workshopRows) as WorkshopRow[]).map((row) => {
        // An error that touches every row is listed once, under the cut list.
        const missing = data?.blockers.filter((b) => b.row === row || (b.row === "all" && row === "list")) ?? [];
        const ready = data && !data.empty && missing.length === 0 && !data.blockers.some((b) => b.row === "all");
        return (
          <li key={row} className="text-sm">
            <p className="flex justify-between gap-3">
              {L.workshopRows[row]}
              <span className={ready ? "font-semibold text-success" : "font-semibold text-attention-foreground"}>
                {!data ? L.calculating : data.empty ? L.noCabinets : ready ? L.ready : L.missing}
              </span>
            </p>
            {missing.map(({ text, fix }) => (
              <p key={text} className="flex flex-wrap items-center gap-x-2 text-[13px]">
                <span className="text-attention-foreground">{text}</span>
                {fix === "kitchen" ? (
                  <button type="button" onClick={toKitchen} className={ACTION}>
                    {B.fix[fix]}
                  </button>
                ) : fix === "hardware" && !isAdmin ? (
                  <span className="text-muted-foreground">{B.adminFixes}</span>
                ) : (
                  <a href={hrefs[fix]} className={ACTION}>
                    {B.fix[fix]}
                  </a>
                )}
              </p>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
