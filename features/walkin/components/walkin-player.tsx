"use client";

import { useCallback, useEffect, useReducer, useState, useSyncExternalStore } from "react";

import type { PortalWalkin } from "../queries";
import { AUTO_MS, startWalk, walkReducer } from "../walk";

import { WALK_FRAME } from "./walk-header";
import { WalkinFilm } from "./walkin-film";
import { WalkinStills } from "./walkin-stills";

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

type Props = { walkin: PortalWalkin; projectId: string; hint: string; /** Stop to begin at, e.g. back from a request. */ start: number; photos: boolean };

/** The walk-in: poster first, then the film tied to the finger; stills when the film cannot play or photos were asked for. */
export function WalkinPlayer({ walkin, projectId, hint, start, photos }: Props) {
  const [walk, send] = useReducer(walkReducer, start, startWalk);
  const [failed, setFailed] = useState(false);
  const onFailed = useCallback(() => setFailed(true), []);
  const noFilm = !walkin.filmUrl && walkin.frameUrls.length === 0;
  const stills = useStills(walkin.data.format);

  useEffect(() => {
    if (!walk.playing) return;
    const timer = setTimeout(() => send({ type: "tick" }), AUTO_MS);
    return () => clearTimeout(timer);
  }, [walk.playing, walk.stop]);

  const touch = () => send({ type: "touch" });
  const drag = () => send({ type: "drag" });
  const props = { walkin, projectId, hint, walk, send };
  return (
    <div className="fixed inset-0 z-50 bg-neutral-950" onPointerDownCapture={touch} onKeyDownCapture={touch} onWheelCapture={drag} onTouchMoveCapture={drag}>
      {/* Stays under the film, so there is a picture before, while and after it loads. */}
      <div className={WALK_FRAME}>
        {/* Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={walkin.stillUrls[start]} alt="" className="absolute inset-0 size-full object-cover" />
      </div>
      {stills === null ? null : stills || noFilm || failed || photos ? (
        <WalkinStills {...props} />
      ) : (
        <WalkinFilm {...props} onFailed={onFailed} />
      )}
    </div>
  );
}
