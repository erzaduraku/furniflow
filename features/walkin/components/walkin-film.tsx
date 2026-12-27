"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import { buildReel, clamp, filmTimeAt } from "../camera-path";
import { FILM_HEIGHT, FILM_WIDTH } from "../types";
import { MOVE_MS, moveAt, stopAt, stopTime } from "../walk";

import { createFrameStore } from "./frame-store";
import { WALK_FRAME } from "./walk-header";
import { WalkOverlay, type WalkProps } from "./walk-overlay";

/** Scroll distance per second of the reel. */
const DVH_PER_SECOND = 80;
/** How fast the picture catches up with the scroll (from the skill's engine). */
const SMOOTHING = 7;

type Move = { from: number; to: number; start: number };

/** The film tied to the scroll; a tap on a dot, "next" and auto-play scroll it for the client. */
export function WalkinFilm({ onFailed, ...props }: WalkProps & { onFailed: () => void }) {
  const { walkin, walk, send } = props;
  const { data, filmUrl, frameUrls } = walkin;
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const move = useRef<Move | null>(null);
  const standing = useRef(walk.stop);
  const reel = useMemo(() => buildReel(data.stops.map((s) => s.frame / data.fps)), [data]);

  const placeOf = useCallback((element: HTMLElement, stop: number) => (stopTime(reel, stop) / reel.length) * (element.scrollHeight - element.clientHeight), [reel]);

  useEffect(() => {
    standing.current = walk.stop;
  }, [walk.stop]);

  // Opened at a stop, or shown again after the page was kept hidden: stand there at once.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = placeOf(element, standing.current);
  }, [placeOf]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    move.current = walk.goal && { from: element.scrollTop, to: placeOf(element, walk.goal.stop), start: performance.now() };
  }, [walk.goal, placeOf]);

  useEffect(() => {
    const element = scroller.current;
    const context = canvas.current?.getContext("2d");
    if (!element || !context) return;
    const store = createFrameStore(onFailed);
    // Only once the page stays: React mounts twice in development, and a worker closed while loading breaks the next one.
    const begin = setTimeout(() => (filmUrl ? store.decode(filmUrl) : void store.load(frameUrls)));

    const scrolled = () => {
      const max = element.scrollHeight - element.clientHeight;
      return max > 0 ? clamp(element.scrollTop / max) : 0;
    };
    let p = scrolled();
    let direction = 1;
    let last = performance.now();
    let request = 0;
    // The stop on the card changes with the client's own scrolling only, never halfway through the player's move.
    let at = element.scrollTop;
    let seen = -1;
    let moving = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (move.current) {
        const { from, to, start } = move.current;
        element.scrollTop = moveAt(from, to, now - start);
        moving = now - start < MOVE_MS;
        if (!moving) move.current = null;
        at = element.scrollTop;
        seen = -1;
      } else if (moving || element.scrollTop !== at) {
        // Also when a move was cut short: the card says where the film really stands.
        moving = false;
        at = element.scrollTop;
        const stop = stopAt(reel, scrolled() * reel.length);
        if (stop !== seen) send({ type: "seen", stop });
        seen = stop;
      }
      const distance = scrolled() - p;
      if (Math.abs(distance) > 1e-5) direction = Math.sign(distance);
      p += distance * (1 - Math.exp(-dt * SMOOTHING));

      const frame = clamp(filmTimeAt(reel, p * reel.length) * data.fps, 0, data.frameCount - 1);
      if (store.draw(context, frame, direction)) canvas.current!.style.opacity = "1";
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => {
      clearTimeout(begin);
      cancelAnimationFrame(request);
      store.close();
    };
  }, [data, filmUrl, frameUrls, reel, send, onFailed]);

  return (
    <div ref={scroller} className="absolute inset-0 [scrollbar-width:none] overflow-y-auto overscroll-contain">
      <div style={{ height: `${Math.round(100 + reel.length * DVH_PER_SECOND)}dvh` }}>
        <div className="sticky top-0">
          <div className={WALK_FRAME}>
            <canvas ref={canvas} width={FILM_WIDTH} height={FILM_HEIGHT} className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500" />
            <WalkOverlay {...props} />
          </div>
        </div>
      </div>
    </div>
  );
}
