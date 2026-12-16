import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from "three";

import type { TextureKind } from "./finishes";

/*
 * Procedural surface textures (generated once per kind in the browser, no downloads). They are neutral light-grey
 * patterns: the material colour tints them, so one texture serves every colour of a surface type. Seeded, so every
 * load looks the same.
 */

export type ProceduralKind = TextureKind | "planks";

const SIZE = 512;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

function grain(ctx: CanvasRenderingContext2D, rand: () => number, y0 = 0, h = SIZE) {
  for (let i = 0; i < 160; i++) {
    const y = y0 + rand() * h;
    const amp = 1 + rand() * 4;
    const freq = 0.005 + rand() * 0.02;
    const phase = rand() * Math.PI * 2;
    ctx.strokeStyle = grey(rand() < 0.5 ? 150 : 205, 0.08 + rand() * 0.18);
    ctx.lineWidth = 0.6 + rand() * 2.2;
    ctx.beginPath();
    for (let x = 0; x <= SIZE; x += 8) {
      const yy = y + Math.sin(x * freq + phase) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
}

function draw(kind: ProceduralKind, ctx: CanvasRenderingContext2D) {
  const rand = rng(kind.length * 7919 + kind.charCodeAt(0));
  ctx.fillStyle = grey(kind === "grain" || kind === "planks" ? 228 : 240);
  ctx.fillRect(0, 0, SIZE, SIZE);
  switch (kind) {
    case "grain":
      grain(ctx, rand);
      break;
    case "planks": {
      // 4 rows of planks per repeat, staggered joints.
      const rows = 4;
      const rowH = SIZE / rows;
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = grey(212 + Math.floor(rand() * 30));
        ctx.fillRect(0, r * rowH, SIZE, rowH);
        grain(ctx, rand, r * rowH, rowH);
        ctx.fillStyle = grey(120, 0.55);
        ctx.fillRect(0, r * rowH, SIZE, 2);
        const joint = ((r * 0.37 + 0.2) % 1) * SIZE;
        ctx.fillRect(joint, r * rowH, 2, rowH);
      }
      break;
    }
    case "fine":
      for (let i = 0; i < 9000; i++) {
        ctx.fillStyle = grey(rand() < 0.5 ? 215 : 255, 0.25);
        ctx.fillRect(rand() * SIZE, rand() * SIZE, 1.5, 1.5);
      }
      break;
    case "speckle":
      for (let i = 0; i < 5000; i++) {
        const dark = rand() < 0.6;
        ctx.fillStyle = grey(dark ? 90 + rand() * 80 : 255, dark ? 0.35 : 0.6);
        const r = 0.5 + rand() * (dark ? 2.2 : 1.4);
        ctx.beginPath();
        ctx.arc(rand() * SIZE, rand() * SIZE, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case "tile": {
      const n = 2;
      const t = SIZE / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          ctx.fillStyle = grey(232 + Math.floor(rand() * 20));
          ctx.fillRect(i * t, j * t, t, t);
        }
      }
      ctx.fillStyle = grey(160);
      for (let i = 0; i <= n; i++) {
        ctx.fillRect(i * t - 3, 0, 6, SIZE);
        ctx.fillRect(0, i * t - 3, SIZE, 6);
      }
      break;
    }
    case "brushed":
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = grey(rand() < 0.5 ? 200 : 255, 0.2);
        ctx.fillRect(0, rand() * SIZE, SIZE, 0.7);
      }
      break;
  }
}

/** Creates a tiling texture; the caller owns it and disposes it. Returns null where no canvas is available. */
export function createProceduralTexture(kind: ProceduralKind, anisotropy = 4): Texture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  draw(kind, ctx);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = anisotropy;
  return texture;
}
