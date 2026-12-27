"use client";

import { ArrowUp, Play } from "lucide-react";
import Link from "next/link";
import type { Dispatch } from "react";

import { designButton } from "@/components/layout/design";
import { portalHref } from "@/features/portal/links";
import { cn } from "@/lib/utils";

import { STOP_TITLES, WALKIN_TEXT as T } from "../labels";
import type { PortalWalkin } from "../queries";
import type { Walk, WalkEvent } from "../walk";

import { WALK_SHADE, WalkHeader } from "./walk-header";

export type WalkProps = { walkin: PortalWalkin; projectId: string; hint: string; walk: Walk; send: Dispatch<WalkEvent> };

function StopRail({ count, walk, send }: { count: number } & Pick<WalkProps, "walk" | "send">) {
  return (
    <nav aria-label={T.stops} className="absolute top-1/2 right-1 z-10 flex -translate-y-1/2 flex-col">
      <span aria-hidden className="absolute inset-y-5.5 left-1/2 w-0.5 -translate-x-1/2 bg-white/45">
        <span className="block w-full bg-white motion-safe:transition-[height] motion-safe:duration-500" style={{ height: `${(walk.stop / (count - 1)) * 100}%` }} />
      </span>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={T.stop(i + 1)}
          aria-current={i === walk.stop ? "step" : undefined}
          onClick={() => send({ type: "jump", stop: i })}
          className="relative flex size-11 items-center justify-center"
        >
          <span className={cn("rounded-full border-2 border-white", i === walk.stop ? "size-3.5" : "size-2.5", i <= walk.stop ? "bg-white" : "bg-neutral-700")} />
        </button>
      ))}
    </nav>
  );
}

/** Everything drawn over the picture: header, dots, start hint, the white card and the last stop's buttons. */
export function WalkOverlay({ walkin, projectId, hint, walk, send }: WalkProps) {
  const { stops } = walkin.data;
  const stop = stops[walk.stop];
  const last = walk.stop === stops.length - 1;
  const noteHref = portalHref(projectId, "shenim", { ndalesa: stop.key });
  const open = walkin.reviewStatus === "awaiting_approval";

  return (
    <>
      <div aria-hidden className={WALK_SHADE} />
      <button type="button" aria-label={T.forward} disabled={last} onClick={() => send({ type: "next" })} className="absolute inset-0 size-full" />
      <WalkHeader hint={hint} detailsHref={portalHref(projectId, "detajet")} />
      <StopRail count={stops.length} walk={walk} send={send} />

      {walk.stop === 0 && !walk.playing && (
        <div className="pointer-events-none absolute inset-x-14 top-[44%] flex flex-col items-center gap-3">
          <p className="flex items-center gap-2 rounded-full bg-black/70 px-4 py-2.5 text-center text-[15px] font-semibold text-white">
            <ArrowUp className="size-5 shrink-0 motion-safe:animate-bounce" aria-hidden />
            {T.scrollHint}
          </p>
          <button type="button" onClick={() => send({ type: "play" })} className="pointer-events-auto flex h-11 items-center gap-2 rounded-full bg-card px-5 text-sm font-semibold">
            <Play className="size-4" aria-hidden />
            {T.play}
          </button>
        </div>
      )}

      <div className="absolute inset-x-4 bottom-[max(1.375rem,env(safe-area-inset-bottom))] space-y-2.5">
        <section aria-live="polite" className="space-y-1.5 rounded-xl bg-card px-4 py-3.5 text-foreground">
          <p className="text-[13px] text-muted-foreground tabular-nums">{T.counter(walk.stop + 1, stops.length)}</p>
          <h2 className="text-xl leading-tight font-semibold">{STOP_TITLES[stop.key]}</h2>
          {stop.labels.slice(0, 2).map((line) => (
            <p key={line} className="text-sm text-pretty text-ink-2">
              {line}
            </p>
          ))}
          {!last && (
            <Link href={noteHref} className="-mb-2 flex min-h-11 items-center text-sm font-semibold text-primary">
              {T.change}
            </Link>
          )}
        </section>
        {last && (
          <div className="grid grid-cols-2 gap-2">
            {(open || walkin.reviewStatus === "approved") && (
              <Link href={portalHref(projectId, "mirato")} className={designButton("primary", "col-span-2 h-13 text-base")}>
                {open ? T.approve : T.approved}
              </Link>
            )}
            <button type="button" onClick={() => send({ type: "jump", stop: 0 })} className={designButton("secondary", "h-13 px-2 text-[15px]")}>
              {T.again}
            </button>
            <Link href={noteHref} className={designButton("secondary", "h-13 px-2 text-[15px]")}>
              {T.request}
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
