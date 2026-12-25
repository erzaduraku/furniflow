"use client";

import { useCallback, useSyncExternalStore } from "react";

/*
 * Ticks of the workshop screens (cut strips, assembly steps), kept in this browser only: "1,2,5" per key.
 */

const EVENT = "furniflow:workshop-checks";

export const stepsKey = (orderId: string, componentId: string) => `workshop:${orderId}:${componentId}:steps`;
export const cutsKey = (orderId: string, sheet: number) => `workshop:${orderId}:sheet-${sheet}:cuts`;

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

const parse = (value: string) => new Set(value.split(",").filter(Boolean).map(Number));

export function useChecks(key: string) {
  const value = useSyncExternalStore(subscribe, () => read(key), () => "");
  const setCheck = useCallback(
    (nr: number, done: boolean) => {
      const next = parse(read(key));
      if (done) next.add(nr);
      else next.delete(nr);
      try {
        localStorage.setItem(key, [...next].sort((a, b) => a - b).join(","));
      } catch {
        // Storage blocked: ticks are a convenience only.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return { checked: parse(value), setCheck };
}

/** Number of ticks per key, for the component list. */
export function useCheckCounts(keys: string[]): number[] {
  const joined = useSyncExternalStore(subscribe, () => keys.map((k) => parse(read(k)).size).join(","), () => keys.map(() => 0).join(","));
  return joined.split(",").map(Number);
}
