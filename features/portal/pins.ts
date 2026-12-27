/*
 * Requests pinned on a picture (pure). The position is a share of the picture's width and height, so a pin stays on
 * the same spot at every size.
 */

/** The four choices on the phone and the change-request category each one stores. */
export const NOTE_CATEGORIES = ["colors", "handles_accessories", "furniture_dimensions", "other"] as const;
export type NoteCategory = (typeof NOTE_CATEGORIES)[number];

export const MAX_NOTES = 10;

export type Pin = { x: number; y: number };
type Size = { width: number; height: number };

const round4 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000;

/** Where a tap landed on a picture drawn with `object-fit: cover`; null outside the picture. */
export function pinFromTap(tap: Pin, box: Size, image: Size): Pin | null {
  const scale = Math.max(box.width / image.width, box.height / image.height);
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const x = (tap.x - (box.width - image.width * scale) / 2) / (image.width * scale);
  const y = (tap.y - (box.height - image.height * scale) / 2) / (image.height * scale);
  return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x: round4(x), y: round4(y) };
}

/** The place of a pin in the box, in pixels (the inverse of `pinFromTap`). */
export function pinInBox(pin: Pin, box: Size, image: Size) {
  const scale = Math.max(box.width / image.width, box.height / image.height);
  return { left: (box.width - image.width * scale) / 2 + pin.x * image.width * scale, top: (box.height - image.height * scale) / 2 + pin.y * image.height * scale };
}

/** Sends one after another; when one fails, returns it and the rest, so what already went out is never sent twice. */
export async function sendInOrder<T>(items: readonly T[], send: (item: T) => Promise<boolean>): Promise<T[]> {
  for (const [i, item] of items.entries()) if (!(await send(item).catch(() => false))) return items.slice(i);
  return [];
}

/** Title of the change request: the stop it is about and the first words, "Te tavolina · Doreza të zeza". */
export function noteTitle(text: string, stop: string | null, max = 80): string {
  const line = text.trim().split(/\r?\n/)[0];
  const short = line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
  return stop ? `${stop} · ${short}` : short;
}
