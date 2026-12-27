"use client";

import { useRef } from "react";

import { cn } from "@/lib/utils";

import { STOP_TITLES } from "../labels";
import { swipedStop } from "../walk";

import { WALK_FRAME } from "./walk-header";
import { WalkOverlay, type WalkProps } from "./walk-overlay";

/** Reduced motion, an old browser or no film file: the five stops as pictures, one at a time. */
export function WalkinStills(props: WalkProps) {
  const { walkin, walk, send } = props;
  const from = useRef<number | null>(null);
  return (
    <div className="absolute inset-0">
      <div
        className={cn(WALK_FRAME, "touch-none")}
        onTouchStart={(e) => {
          from.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          const to = from.current === null ? null : swipedStop(walk.stop, from.current, e.changedTouches[0].clientY);
          if (to !== null) send({ type: "jump", stop: to });
        }}
      >
        {walkin.data.stops.map((stop, i) => (
          // Signed, short-lived storage URL: plain <img> (next/image would cache it beyond its validity).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={stop.key}
            src={walkin.stillUrls[i]}
            alt={i === walk.stop ? STOP_TITLES[stop.key] : ""}
            className={cn("absolute inset-0 size-full object-cover motion-safe:transition-opacity motion-safe:duration-500", i !== walk.stop && "opacity-0")}
          />
        ))}
        <WalkOverlay {...props} />
      </div>
    </div>
  );
}
