"use client";

import { AlertTriangle, Check } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useState } from "react";

import type { GeneratedCabinet } from "@/engines/cabinet";
import { toWebp } from "@/features/furniture/visualization/render-upload";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import { ASSEMBLY_LABELS as L, HOWTO_LABELS } from "../labels";
import type { AssemblyStep } from "../logic/assembly";
import { stepsKey, useChecks } from "./use-checks";

const CabinetScene = dynamic(() => import("./cabinet-scene"), { ssr: false });

export type GuideStep = AssemblyStep & { needs: string };

type Props = {
  orderId: string;
  componentId: string;
  steps: GuideStep[];
  minutes: number;
  cabinet: GeneratedCabinet;
  /** Storage path and signed URL (null = not rendered yet) per step. */
  pictures: { path: string; url: string | null }[];
  nextComponent: { code: string; href: string } | null;
};

/** Step pictures: the cached ones, and the missing ones rendered here one by one and stored for everybody. */
function useStepPictures(pictures: Props["pictures"]) {
  const [urls, setUrls] = useState(() => pictures.map((p) => p.url));
  const [failed, setFailed] = useState(false);
  const missing = failed ? -1 : urls.findIndex((u) => !u);
  const onCapture = useCallback(
    async (nr: number, image: Blob) => {
      try {
        // Safari cannot write webp: show the picture as captured and leave storing it to another browser.
        const webp = await toWebp(image).catch(() => null);
        const url = URL.createObjectURL(webp ?? image);
        setUrls((list) => list.map((u, i) => (i === nr - 1 ? (u ?? url) : u)));
        if (!webp) return;
        // Best effort: people without edit rights (or a second tab) simply keep the local picture.
        await createClient().storage.from("project-renders").upload(pictures[nr - 1].path, webp, { contentType: "image/webp" });
      } catch {
        setFailed(true);
      }
    },
    [pictures],
  );
  const onError = useCallback(() => setFailed(true), []);
  return { urls, missing, failed, onCapture, onError };
}

export function AssemblyGuide({ orderId, componentId, steps, minutes, cabinet, pictures, nextComponent }: Props) {
  const { checked, setCheck } = useChecks(stepsKey(orderId, componentId));
  const [picked, setPicked] = useState<number | null>(null);
  const { urls, missing, failed, onCapture, onError } = useStepPictures(pictures);

  const now = steps.find((s) => !checked.has(s.nr))?.nr ?? steps.length;
  const step = steps.find((s) => s.nr === picked) ?? steps[now - 1];
  const last = step.nr === steps.length;
  const finish = () => {
    setCheck(step.nr, true);
    setPicked(last ? step.nr : step.nr + 1);
  };
  const toRender = missing >= 0 ? steps[missing] : null;

  return (
    <div className="flex flex-col gap-[18px] xl:flex-row xl:items-start">
      <section aria-labelledby="steps" className="space-y-2 xl:w-[240px] xl:shrink-0">
        <h2 id="steps" className="text-base font-semibold">
          {L.summary(steps.length, minutes)}
        </h2>
        <ol className="space-y-1.5">
          {steps.map((s) => {
            const done = checked.has(s.nr);
            const current = s.nr === step.nr;
            return (
              <li key={s.nr} className={cn("flex min-h-12 items-center gap-1 rounded-xl border bg-card pr-3", current && "border-2 border-primary")}>
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input type="checkbox" checked={done} onChange={(e) => setCheck(s.nr, e.target.checked)} aria-label={`${L.stepShort(s.nr)}: ${L.done}`} className="size-[22px] accent-primary" />
                </label>
                <button type="button" onClick={() => setPicked(s.nr)} aria-current={current ? "step" : undefined} className="min-h-11 min-w-0 flex-1 text-left">
                  <span className={cn("block text-sm leading-tight", current && "font-bold")}>
                    {s.nr}. {s.title}
                  </span>
                  {(done || s.nr === now) && <span className={cn("text-xs font-medium", done ? "text-success" : "text-attention-foreground")}>{done ? L.done : L.now}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="min-w-0 flex-1 space-y-[18px]">
        <section className="space-y-4 rounded-[14px] border bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold">{L.step(step.nr, steps.length, step.title)}</h2>
            <span className="text-[13px] text-muted-foreground">{L.colored}</span>
          </div>
          <div className="flex aspect-[3/2] items-center justify-center overflow-hidden rounded-lg bg-surface-2">
            {urls[step.nr - 1] ? (
              // Signed or in-memory URL: plain <img> (next/image would cache it beyond its validity).
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[step.nr - 1]!} alt={step.title} className="size-full object-contain" />
            ) : (
              <p className="text-sm text-muted-foreground">{failed ? HOWTO_LABELS.noDrawing : HOWTO_LABELS.loadingDrawing}</p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {steps.map((s) => (
              <button
                key={s.nr}
                type="button"
                onClick={() => setPicked(s.nr)}
                aria-label={`${L.stepShort(s.nr)}: ${s.title}`}
                className={cn("relative aspect-[3/2] min-h-11 overflow-hidden rounded-lg bg-surface-2 outline outline-line-strong", s.nr === step.nr && "outline-3 outline-primary")}
              >
                {urls[s.nr - 1] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[s.nr - 1]!} alt="" className="size-full object-cover" />
                )}
                <span className="absolute top-1 left-1 flex size-[22px] items-center justify-center rounded-full bg-card text-xs font-bold text-primary">
                  {checked.has(s.nr) ? <Check className="size-3.5" aria-hidden /> : s.nr}
                </span>
              </button>
            ))}
          </div>
          <p className="text-base">{step.text}</p>
          <div className="flex flex-wrap gap-2 text-sm">
            {step.needs && <span className="rounded-lg bg-surface-2 px-3 py-1.5">{L.needs(step.needs)}</span>}
            <span className="rounded-lg bg-surface-2 px-3 py-1.5">{L.tool(step.tool)}</span>
          </div>
          {step.tip && (
            <p className="flex gap-2.5 rounded-xl border border-attention bg-attention-soft p-3.5 text-sm text-attention-foreground">
              <AlertTriangle className="size-5 shrink-0" aria-hidden />
              {step.tip}
            </p>
          )}
        </section>

        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" disabled={step.nr === 1} onClick={() => setPicked(step.nr - 1)} className="min-h-[52px] rounded-xl border border-input bg-card px-5 text-[15px] font-medium hover:bg-muted disabled:invisible">
            {L.previous(step.nr - 1)}
          </button>
          {last && checked.has(step.nr) && nextComponent ? (
            <Link href={nextComponent.href} className="inline-flex min-h-[52px] items-center rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground hover:bg-primary-hover">
              {L.nextComponent(nextComponent.code)}
            </Link>
          ) : (
            <button type="button" onClick={finish} className="min-h-[52px] rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground hover:bg-primary-hover">
              {last ? L.finish : L.next(step.nr + 1)}
            </button>
          )}
        </div>
      </div>

      {toRender && (
        <div aria-hidden className="pointer-events-none fixed top-0 -left-[2000px] h-[640px] w-[960px]">
          <CabinetScene
            cabinet={cabinet}
            step={{ nr: toRender.nr, previous: steps.slice(0, missing).flatMap((s) => s.types), added: toRender.types }}
            onCapture={onCapture}
            onError={onError}
          />
        </div>
      )}
    </div>
  );
}
