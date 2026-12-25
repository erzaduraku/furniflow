"use client";

import { useSyncExternalStore } from "react";

/** The 2D canvas cannot use CSS classes: the theme's colours are read from the page once it is in the browser. */
const VARIABLES = {
  primary: "--primary",
  accent: "--accent",
  card: "--card",
  floor: "--background",
  wall: "--foreground",
  grid: "--line-soft",
  muted: "--muted-2",
  ink: "--ink-2",
  info: "--info",
} as const;

export type PlanColors = Record<keyof typeof VARIABLES, string>;

let cached: PlanColors | null = null;

function read(): PlanColors {
  if (!cached) {
    const style = getComputedStyle(document.documentElement);
    cached = Object.fromEntries(Object.entries(VARIABLES).map(([key, name]) => [key, style.getPropertyValue(name).trim()])) as PlanColors;
  }
  return cached;
}

const never = () => () => {};

export const usePlanColors = (): PlanColors | null => useSyncExternalStore(never, read, () => null);
