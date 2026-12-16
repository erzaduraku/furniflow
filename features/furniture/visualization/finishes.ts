import type { CabinetPart, MaterialSlot } from "@/engines/cabinet";

import type { CatalogMaterial } from "../materials/catalog";
import { DEFAULT_PREVIEW_COLORS, HARDWARE_PREVIEW_COLOR } from "../preview-materials";

/*
 * Rendering finishes: how a material reference looks in the 3D view (surface type, roughness, metalness, texture and
 * its real-world size). Visual only: no thickness, price or other manufacturing data is derived here. The catalog's
 * own colour and roughness always win; the surface type adds the texture and sheen.
 */

export type SurfaceType = "melamine" | "wood" | "mdf" | "lacquer" | "stone" | "glass" | "metal" | "ceramic";
export type TextureKind = "grain" | "fine" | "speckle" | "tile" | "brushed";

export type Finish = {
  surface: SurfaceType;
  color: string;
  roughness: number;
  metalness: number;
  /** Glossy coat (lacquer, polished stone). */
  clearcoat: number;
  opacity: number;
  texture: TextureKind | null;
  /** Real-world size covered by one texture repeat, mm (keeps texture density independent of part size). */
  tileMm: number;
  /** Uploaded texture of the material record, when it has one. */
  textureUrl: string | null;
};

/** Catalog categories (preview and future materials table) → surface type. Unknown categories render as melamine. */
const CATEGORY_SURFACE: Record<string, SurfaceType> = {
  melamine: "melamine",
  chipboard: "melamine",
  particleboard: "melamine",
  laminate: "melamine",
  hpl: "melamine",
  decor: "wood",
  veneer: "wood",
  wood: "wood",
  solid_wood: "wood",
  lacquer: "lacquer",
  gloss: "lacquer",
  high_gloss: "lacquer",
  matte: "lacquer",
  acrylic: "lacquer",
  hdf: "mdf",
  mdf: "mdf",
  worktop: "stone",
  countertop: "stone",
  stone: "stone",
  quartz: "stone",
  granite: "stone",
  marble: "stone",
  compact: "stone",
  glass: "glass",
  metal: "metal",
  aluminium: "metal",
  steel: "metal",
  ceramic: "ceramic",
  tile: "ceramic",
};

const SURFACE_DEFAULTS: Record<SurfaceType, Omit<Finish, "surface" | "color" | "textureUrl">> = {
  melamine: { roughness: 0.6, metalness: 0, clearcoat: 0, opacity: 1, texture: "fine", tileMm: 400 },
  wood: { roughness: 0.65, metalness: 0, clearcoat: 0, opacity: 1, texture: "grain", tileMm: 800 },
  mdf: { roughness: 0.85, metalness: 0, clearcoat: 0, opacity: 1, texture: "fine", tileMm: 300 },
  lacquer: { roughness: 0.3, metalness: 0, clearcoat: 0.6, opacity: 1, texture: null, tileMm: 1000 },
  stone: { roughness: 0.35, metalness: 0, clearcoat: 0.3, opacity: 1, texture: "speckle", tileMm: 600 },
  glass: { roughness: 0.05, metalness: 0, clearcoat: 0, opacity: 0.35, texture: null, tileMm: 1000 },
  metal: { roughness: 0.35, metalness: 0.85, clearcoat: 0, opacity: 1, texture: "brushed", tileMm: 200 },
  ceramic: { roughness: 0.25, metalness: 0, clearcoat: 0.2, opacity: 1, texture: "tile", tileMm: 1200 },
};

export const surfaceOfCategory = (category: string | null | undefined): SurfaceType =>
  (category && CATEGORY_SURFACE[category.trim().toLowerCase().replace(/[\s-]+/g, "_")]) || "melamine";

export function finishFor(material: Pick<CatalogMaterial, "category" | "color" | "roughness" | "textureUrl"> | null, fallback: { surface: SurfaceType; color: string }): Finish {
  const surface = material ? surfaceOfCategory(material.category) : fallback.surface;
  const d = SURFACE_DEFAULTS[surface];
  return {
    surface,
    ...d,
    // A supplied texture already carries the colour: tinting it with the catalog colour would darken it twice.
    color: material ? (material.textureUrl ? "#ffffff" : material.color) : fallback.color,
    roughness: material?.roughness ?? d.roughness,
    textureUrl: material?.textureUrl ?? null,
  };
}

/**
 * Finish of a cabinet part: board parts use their slot's material (or the slot's neutral default); handles use the
 * handle material when one is chosen; other hardware is metal. A custom finish colour replaces the material colour and
 * keeps its surface (sheen, texture).
 */
export function partFinish(part: Pick<CabinetPart, "kind" | "materialSlot"> & { finishColor?: string | null }, material: CatalogMaterial | null): Finish {
  const tint = (f: Finish): Finish => (part.finishColor ? { ...f, color: part.finishColor } : f);
  if (part.materialSlot === "handle") return tint(finishFor(material, { surface: "metal", color: HARDWARE_PREVIEW_COLOR }));
  if (part.kind === "hardware" || !part.materialSlot) return finishFor(null, { surface: "metal", color: HARDWARE_PREVIEW_COLOR });
  return tint(finishFor(material, { surface: "melamine", color: DEFAULT_PREVIEW_COLORS[part.materialSlot as MaterialSlot] }));
}

export const COUNTERTOP_DEFAULT = { surface: "stone" as const, color: "#d6d3cd" };

/** Stable key: one GPU material per distinct finish. */
export const finishKey = (f: Finish) => [f.surface, f.color, f.roughness, f.metalness, f.clearcoat, f.opacity, f.texture, f.tileMm, f.textureUrl].join("|");

// ---------------------------------------------------------------------------- texture coordinates

export type Axis = "x" | "y" | "z";
const AXES: Axis[] = ["x", "y", "z"];

/**
 * Box-projected texture coordinates in real-world units: each face uses its two in-plane axes, scaled so one texture
 * repeat covers `tileMm`. The texture's u axis (grain) follows `grainAxis` when it lies in the face, so wood grain runs
 * along a part's length whatever its size, and a wider part shows more texture instead of a stretched one.
 * `positions` and `normals` are flat xyz arrays in world units (metres).
 */
export function boxProjectedUVs(positions: ArrayLike<number>, normals: ArrayLike<number>, tileMm: number, grainAxis: Axis | null): Float32Array {
  const count = positions.length / 3;
  const uv = new Float32Array(count * 2);
  const scale = 1000 / tileMm;
  for (let i = 0; i < count; i++) {
    const n = [Math.abs(normals[i * 3]), Math.abs(normals[i * 3 + 1]), Math.abs(normals[i * 3 + 2])];
    const normalAxis = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
    const inPlane = [0, 1, 2].filter((a) => a !== normalAxis);
    const grain = grainAxis ? AXES.indexOf(grainAxis) : -1;
    // Default: horizontal axis first on vertical faces (x or z), so plain finishes stay level.
    const [ua, va] = inPlane.includes(grain) ? [grain, inPlane.find((a) => a !== grain)!] : normalAxis === 1 ? [0, 2] : [inPlane.find((a) => a !== 1)!, 1];
    uv[i * 2] = positions[i * 3 + ua] * scale;
    uv[i * 2 + 1] = positions[i * 3 + va] * scale;
  }
  return uv;
}
