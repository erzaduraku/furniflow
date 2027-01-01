/*
 * Screenshot capture of the 3D view. `captureCanvas` returns a PNG Blob, so the same capture can later be attached to a
 * client presentation or quotation; `downloadBlob` saves it locally. Nothing is uploaded.
 */

export const SCREENSHOT_LONG_EDGE = 2560;
const MAX_RATIO = 4;

/** Pixel ratio that renders a viewport of `width` × `height` CSS pixels with its long edge at about `longEdge` pixels. */
export function screenshotPixelRatio(width: number, height: number, currentRatio: number, longEdge = SCREENSHOT_LONG_EDGE): number {
  const edge = Math.max(width, height);
  if (edge <= 0) return currentRatio;
  return Math.min(MAX_RATIO, Math.max(currentRatio, longEdge / edge));
}

export const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** e.g. `kitchen-renovation_main-kitchen_2026-12-16_14-05-09.png`. */
export function screenshotFilename(parts: string[], date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  const name = parts.map(slug).filter(Boolean).join("_") || "furniflow";
  return `${name}_${stamp}.png`;
}

/** The parts of the renderer a capture needs (kept minimal so the capture is testable without WebGL). */
export type CaptureTarget = {
  canvas: { toBlob: (cb: (blob: Blob | null) => void, type?: string) => void };
  size: { width: number; height: number };
  getPixelRatio: () => number;
  setPixelRatio: (ratio: number) => void;
  setSize: (width: number, height: number, updateStyle: boolean) => void;
  render: () => void;
};

/**
 * Renders one frame at screenshot resolution and reads it back in the same task (no `preserveDrawingBuffer` needed),
 * then restores the renderer.
 */
export function captureCanvas(t: CaptureTarget, longEdge = SCREENSHOT_LONG_EDGE): Promise<Blob> {
  const previous = t.getPixelRatio();
  const ratio = screenshotPixelRatio(t.size.width, t.size.height, previous, longEdge);
  t.setPixelRatio(ratio);
  t.setSize(t.size.width, t.size.height, false);
  t.render();
  return new Promise<Blob>((resolve, reject) => {
    t.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Shfletuesi nuk mund ta krijonte foton."))), "image/png");
    t.setPixelRatio(previous);
    t.setSize(t.size.width, t.size.height, false);
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
