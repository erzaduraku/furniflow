"use client";

import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { buildReel, clamp, filmTimeAt, stopOpacity } from "../camera-path";
import { STOP_TITLES, WALKIN_TEXT } from "../labels";
import type { PortalWalkin } from "../queries";
import { FILM_HEIGHT, FILM_WIDTH } from "../types";

import { createFrameStore } from "./frame-store";
import { WalkinStills } from "./walkin-stills";

type Links = { approveHref: string; backHref: string };

/** Scroll distance per second of the reel. */
const DVH_PER_SECOND = 80;
/** How fast the picture catches up with the scroll (from the skill's engine). */
const SMOOTHING = 7;

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** null on the server and during hydration: only the poster is shown until the browser has been asked. */
function useStills(format: PortalWalkin["data"]["format"]): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCED).matches || (format === "mp4" && !("VideoDecoder" in window)),
    () => null,
  );
}

export function ApproveLink({ walkin, href }: { walkin: PortalWalkin; href: string }) {
  return (
    <Link href={href} className={cn(buttonVariants(), "h-12 w-full max-w-sm text-base")}>
      {walkin.reviewStatus === "awaiting_approval" ? WALKIN_TEXT.approve : walkin.reviewStatus === "approved" ? WALKIN_TEXT.approved : WALKIN_TEXT.seeProject}
    </Link>
  );
}

function Film({ walkin, approveHref }: { walkin: PortalWalkin } & Pick<Links, "approveHref">) {
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const captions = useRef<(HTMLDivElement | null)[]>([]);
  const hint = useRef<HTMLParagraphElement>(null);
  const [failed, setFailed] = useState(false);
  const { data, filmUrl, frameUrls } = walkin;
  const reel = useMemo(() => buildReel(data.stops.map((s) => s.frame / data.fps)), [data]);

  useEffect(() => {
    const element = scroller.current;
    const context = canvas.current?.getContext("2d");
    if (!element || !context) return;
    const store = createFrameStore(() => setFailed(true));
    if (filmUrl) store.decode(filmUrl);
    else void store.load(frameUrls);

    const scrolled = () => {
      const max = element.scrollHeight - element.clientHeight;
      return max > 0 ? clamp(element.scrollTop / max) : 0;
    };
    let p = scrolled();
    let direction = 1;
    let last = performance.now();
    let request = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const distance = scrolled() - p;
      if (Math.abs(distance) > 1e-5) direction = Math.sign(distance);
      p += distance * (1 - Math.exp(-dt * SMOOTHING));

      const time = p * reel.length;
      const frame = clamp(filmTimeAt(reel, time) * data.fps, 0, data.frameCount - 1);
      if (store.draw(context, frame, direction)) canvas.current!.style.opacity = "1";
      captions.current.forEach((caption, i) => {
        if (!caption) return;
        const opacity = stopOpacity(reel, i, time);
        caption.style.opacity = String(opacity);
        caption.style.visibility = opacity < 0.01 ? "hidden" : "visible";
        caption.style.pointerEvents = opacity > 0.5 ? "auto" : "none";
      });
      if (hint.current) hint.current.style.opacity = String(1 - clamp(time / 0.6));
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(request);
      store.close();
      setFailed(false);
    };
  }, [data, filmUrl, frameUrls, reel]);

  return (
    <div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain">
      <div style={{ height: `${Math.round(100 + reel.length * DVH_PER_SECOND)}dvh` }}>
        <div className="sticky top-0 h-dvh overflow-hidden">
          <canvas ref={canvas} width={FILM_WIDTH} height={FILM_HEIGHT} className="size-full object-contain opacity-0 transition-opacity duration-500" />
          {failed && <p className="absolute inset-x-4 top-20 rounded-lg bg-background p-3 text-center text-sm">{WALKIN_TEXT.loadFailed}</p>}
          <p ref={hint} className="pointer-events-none absolute inset-x-0 top-16 flex flex-col items-center text-sm font-medium text-white drop-shadow">
            {WALKIN_TEXT.scrollHint}
            <ChevronDown className="size-5 motion-safe:animate-bounce" aria-hidden />
          </p>
          {data.stops.map((stop, i) => (
            <div
              key={stop.key}
              ref={(node) => {
                captions.current[i] = node;
              }}
              className={cn("absolute inset-x-0 bottom-0 flex flex-col items-center gap-1 bg-linear-to-t from-black/80 to-transparent px-4 pt-16 pb-8 text-center text-white", i > 0 && "invisible opacity-0")}
            >
              <h2 className="text-2xl font-semibold">{STOP_TITLES[stop.key]}</h2>
              {stop.labels.map((line) => (
                <p key={line} className="text-sm">
                  {line}
                </p>
              ))}
              {i === data.stops.length - 1 && (
                <div className="mt-3 flex w-full justify-center">
                  <ApproveLink walkin={walkin} href={approveHref} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The walk-in: poster first, then the film tied to the scroll; stills for reduced motion and old browsers. */
export function WalkinPlayer({ walkin, approveHref, backHref }: { walkin: PortalWalkin } & Links) {
  const stills = useStills(walkin.data.format);
  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950 bg-contain bg-center bg-no-repeat"
      style={stills ? undefined : { backgroundImage: `url("${walkin.posterUrl}")` }}
    >
      {stills === true && <WalkinStills walkin={walkin} approveHref={approveHref} />}
      {stills === false && <Film walkin={walkin} approveHref={approveHref} />}
      <Link href={backHref} className="absolute top-2 left-2 z-10 flex h-11 items-center gap-1.5 rounded-full bg-background/90 px-4 text-sm font-medium">
        <ArrowLeft className="size-4" aria-hidden />
        {WALKIN_TEXT.back}
      </Link>
    </div>
  );
}
