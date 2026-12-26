/*
 * Renders the frames and encodes them in the staff browser: MP4/H.264 through WebCodecs (mediabunny, loaded only
 * here), or a webp frame sequence where the browser cannot encode video.
 */

import { FILM_FPS, FILM_FRAMES, poseAt, stopFrames } from "../camera-path";
import { WALKIN_TEXT } from "../labels";
import { routeBetween, type Stop, type StopScene } from "../stops";
import { FILM_HEIGHT, FILM_WIDTH, frameName, MAX_FILM_BYTES, MAX_STILL_BYTES, stillName } from "../types";

import type { DrawPose } from "./film-scene";

export type FilmFile = { name: string; blob: Blob };
export type RenderedFilm = { format: "mp4" | "webp"; fps: number; frameCount: number; stopFrames: number[]; files: FilmFile[] };

const QUALITIES = [0.85, 0.75, 0.65, 0.5, 0.35, 0.2];
/** Every second frame: the webp sequence has to stay under the film's size limit. */
const WEBP_STEP = 2;
const BITRATES = [4_000_000, 2_500_000];

async function toWebpUnder(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob> {
  let out: Blob | null = null;
  for (const quality of QUALITIES) {
    out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!out || out.type !== "image/webp") throw new Error(WALKIN_TEXT.noWebp);
    if (out.size <= maxBytes) return out;
  }
  return out!;
}

/** Lets the progress bar and the cancel button work between frames; throws when cancelled. */
async function breathe(signal: AbortSignal) {
  await new Promise((resolve) => setTimeout(resolve, 0));
  signal.throwIfAborted();
}

export async function renderFilm({ draw, scene, stops, signal, onProgress }: { draw: DrawPose; scene: StopScene; stops: Stop[]; signal: AbortSignal; onProgress: (share: number) => void }): Promise<RenderedFilm> {
  const routes = stops.slice(1).map((stop, i) => routeBetween(stops[i].eye, stop.eye, scene));
  const frame = (i: number) => draw(poseAt(i, stops, routes));
  const at = stopFrames(stops.length);

  const stills: FilmFile[] = [];
  for (const [i, f] of at.entries()) {
    await breathe(signal);
    const blob = await toWebpUnder(frame(f), MAX_STILL_BYTES);
    stills.push({ name: stillName(i), blob });
    if (i === 0) stills.push({ name: "poster.webp", blob });
  }

  const film = await encodeMp4(frame, signal, onProgress);
  if (film) return { format: "mp4", fps: FILM_FPS, frameCount: FILM_FRAMES, stopFrames: at, files: [{ name: "film.mp4", blob: film }, ...stills] };

  const count = Math.ceil(FILM_FRAMES / WEBP_STEP);
  const frames: FilmFile[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    await breathe(signal);
    const blob = await toWebpUnder(frame(i * WEBP_STEP), Math.floor(MAX_FILM_BYTES / count));
    total += blob.size;
    frames.push({ name: `frames/${frameName(i)}`, blob });
    onProgress((i + 1) / count);
  }
  if (total > MAX_FILM_BYTES) throw new Error(WALKIN_TEXT.tooLarge);
  return {
    format: "webp",
    fps: FILM_FPS / WEBP_STEP,
    frameCount: count,
    stopFrames: at.map((f) => Math.min(count - 1, Math.round(f / WEBP_STEP))),
    files: [...frames, ...stills],
  };
}

/** Null when this browser cannot encode H.264. */
async function encodeMp4(frame: (i: number) => HTMLCanvasElement, signal: AbortSignal, onProgress: (share: number) => void): Promise<Blob | null> {
  if (!("VideoEncoder" in window)) return null;
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } = await import("mediabunny");
  if (!(await canEncodeVideo("avc", { width: FILM_WIDTH, height: FILM_HEIGHT, bitrate: BITRATES[0] }))) return null;

  for (const bitrate of BITRATES) {
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
    let source: InstanceType<typeof CanvasSource> | null = null;
    try {
      for (let i = 0; i < FILM_FRAMES; i++) {
        await breathe(signal);
        const canvas = frame(i);
        if (!source) {
          source = new CanvasSource(canvas, { codec: "avc", bitrate });
          output.addVideoTrack(source, { frameRate: FILM_FPS });
          await output.start();
        }
        await source.add(i / FILM_FPS, 1 / FILM_FPS);
        onProgress((i + 1) / FILM_FRAMES);
      }
      await output.finalize();
    } catch (error) {
      await output.cancel().catch(() => undefined);
      throw error;
    }
    if (target.buffer && target.buffer.byteLength <= MAX_FILM_BYTES) return new Blob([target.buffer], { type: "video/mp4" });
  }
  throw new Error(WALKIN_TEXT.tooLarge);
}
