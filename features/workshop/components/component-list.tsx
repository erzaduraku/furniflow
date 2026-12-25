"use client";

import Link from "next/link";

import { cn } from "@/lib/utils";

import { HOWTO_LABELS as L } from "../labels";
import { stepsKey, useCheckCounts } from "./use-checks";

const STEPS = 6;

export function ComponentList({ orderId, step, selected, components }: { orderId: string; step: string; selected: string; components: { id: string; code: string; name: string }[] }) {
  const counts = useCheckCounts(components.map((c) => stepsKey(orderId, c.id)));
  return (
    <aside aria-labelledby="components" className="space-y-2 lg:w-[250px] lg:shrink-0">
      <h2 id="components" className="text-base font-semibold">
        {L.components}
      </h2>
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
        {components.map((c, i) => {
          const current = c.code === selected;
          const status = counts[i] >= STEPS ? "done" : current || counts[i] > 0 ? "now" : "todo";
          return (
            <li key={c.id} className="min-w-[210px] lg:min-w-0">
              <Link
                href={`/production/${orderId}/${step}?k=${c.code}`}
                aria-current={current ? "true" : undefined}
                className={cn("flex min-h-[52px] items-center gap-2.5 rounded-xl border bg-card p-2.5 hover:border-primary", current && "border-2 border-primary bg-teal-soft")}
              >
                <span className={cn("flex size-[34px] shrink-0 items-center justify-center rounded-lg text-[13px] font-bold", current ? "bg-primary text-primary-foreground" : "bg-surface-2")}>{c.code}</span>
                <span className="min-w-0">
                  <span className="block text-sm leading-tight font-medium">{c.name}</span>
                  <span
                    className={cn(
                      "mt-0.5 inline-block text-xs",
                      status === "now" ? "rounded-full bg-attention-soft px-2 py-0.5 font-medium text-attention-foreground" : status === "done" ? "font-medium text-success" : "text-muted-foreground",
                    )}
                  >
                    {L.status[status]}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-muted-foreground">{L.componentsHint}</p>
    </aside>
  );
}
