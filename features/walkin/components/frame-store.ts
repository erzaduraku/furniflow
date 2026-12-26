/*
 * The scroll engine's frames (from the skill's Gym Flythrough): all frames are kept as compressed blobs, and only a
 * small window of bitmaps around the current one; two neighbours are blended so slow scrolling stays smooth.
 */

import { FILM_HEIGHT, FILM_WIDTH } from "../types";

import type { DecodeMessage } from "./decode.worker";

const WINDOW = 36;
const AHEAD = 6;
const BEHIND = 2;
const FETCH_PARALLEL = 6;

export function createFrameStore(onFailed: () => void) {
  const blobs: Blob[] = [];
  const bitmaps = new Map<number, ImageBitmap>();
  const pending = new Set<number>();
  let current = 0;
  let drawn = "";
  let closed = false;
  let worker: Worker | null = null;

  function want(i: number) {
    if (i < 0 || !blobs[i] || bitmaps.has(i) || pending.has(i)) return;
    pending.add(i);
    createImageBitmap(blobs[i]).then((bitmap) => {
      pending.delete(i);
      if (closed) return bitmap.close();
      bitmaps.set(i, bitmap);
      if (bitmaps.size <= WINDOW) return;
      const far = [...bitmaps.keys()].reduce((a, b) => (Math.abs(b - current) > Math.abs(a - current) ? b : a));
      bitmaps.get(far)!.close();
      bitmaps.delete(far);
    }, () => pending.delete(i));
  }

  return {
    /** MP4 film: decoded once in the worker. */
    decode(url: string) {
      worker = new Worker(new URL("./decode.worker.ts", import.meta.url), { type: "module" });
      worker.onerror = onFailed;
      worker.onmessage = (event: MessageEvent<DecodeMessage>) => {
        if ("blob" in event.data) blobs[event.data.index] = event.data.blob;
        else if ("failed" in event.data) onFailed();
        if (!("blob" in event.data)) worker?.terminate();
      };
      worker.postMessage({ url });
    },
    /** webp fallback: the frames are already pictures. */
    async load(urls: string[]) {
      let next = 0;
      await Promise.all(
        Array.from({ length: FETCH_PARALLEL }, async () => {
          while (next < urls.length && !closed) {
            const i = next++;
            const response = await fetch(urls[i]);
            if (!response.ok) throw new Error("frame");
            blobs[i] = await response.blob();
          }
        }),
      ).catch(onFailed);
    },
    /** Draws film frame `x` (fractional) and reports whether there is a picture yet. */
    draw(context: CanvasRenderingContext2D, x: number, direction: number): boolean {
      const i0 = Math.floor(x);
      const blend = x - i0;
      current = i0;
      for (let k = -BEHIND; k <= AHEAD; k++) want(i0 + k * (direction >= 0 ? 1 : -1));
      const first = bitmaps.get(i0);
      if (!first) return false;
      const second = bitmaps.get(i0 + 1);
      const key = `${i0}:${second ? blend.toFixed(2) : 0}`;
      if (key === drawn) return true;
      drawn = key;
      context.globalAlpha = 1;
      context.drawImage(first, 0, 0, FILM_WIDTH, FILM_HEIGHT);
      if (second && blend > 0.02) {
        context.globalAlpha = blend;
        context.drawImage(second, 0, 0, FILM_WIDTH, FILM_HEIGHT);
      }
      return true;
    },
    close() {
      closed = true;
      worker?.terminate();
      bitmaps.forEach((b) => b.close());
      bitmaps.clear();
    },
  };
}
