"use client";

import { useSyncExternalStore } from "react";

/*
 * Recently used and saved finish colours, per browser (localStorage), like the saved camera views. Not project data:
 * the colour actually applied is stored in the cabinet configuration.
 */

const KEYS = { recent: "furniflow:colors:recent", saved: "furniflow:colors:saved" } as const;
const LIMITS = { recent: 8, saved: 16 } as const;
type Kind = keyof typeof KEYS;

const HEX = /^#[0-9a-f]{6}$/;
const EMPTY: string[] = [];
const cache: Record<Kind, { raw: string | null; value: string[] }> = { recent: { raw: null, value: EMPTY }, saved: { raw: null, value: EMPTY } };
const listeners = new Set<() => void>();

export function normalizeHex(input: string): string | null {
  const v = input.trim().toLowerCase().replace(/^#?/, "#");
  if (HEX.test(v)) return v;
  return /^#[0-9a-f]{3}$/.test(v) ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}` : null;
}

function read(kind: Kind): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEYS[kind]);
  } catch {
    return EMPTY;
  }
  if (raw === cache[kind].raw) return cache[kind].value;
  let value: string[] = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) value = parsed.filter((c): c is string => typeof c === "string" && HEX.test(c)).slice(0, LIMITS[kind]);
  } catch {
    value = EMPTY;
  }
  cache[kind] = { raw, value };
  return value;
}

function write(kind: Kind, colors: string[]) {
  try {
    window.localStorage.setItem(KEYS[kind], JSON.stringify(colors.slice(0, LIMITS[kind])));
  } catch {
    // Storage full or disabled: colours are a convenience only.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => (e.key === KEYS.recent || e.key === KEYS.saved) && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const rememberRecentColor = (color: string) => write("recent", [color, ...read("recent").filter((c) => c !== color)]);
export const toggleSavedColor = (color: string) => {
  const saved = read("saved");
  write("saved", saved.includes(color) ? saved.filter((c) => c !== color) : [color, ...saved]);
};

export function useColorMemory() {
  const recent = useSyncExternalStore(subscribe, () => read("recent"), () => EMPTY);
  const saved = useSyncExternalStore(subscribe, () => read("saved"), () => EMPTY);
  return { recent, saved };
}
