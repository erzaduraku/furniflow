"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { BoxGeometry, BufferAttribute, EdgesGeometry, LineBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Material, type Texture } from "three";

import type { CabinetPart } from "@/engines/cabinet";

import { findMaterial, type MaterialCatalog } from "../../materials/catalog";
import { boxProjectedUVs, COUNTERTOP_DEFAULT, finishFor, finishKey, partFinish, type Axis, type Finish } from "../../visualization/finishes";
import { createProceduralTexture, type ProceduralKind } from "../../visualization/textures";

type CabinetResources = {
  box: BoxGeometry;
  /** Outline of the unit box, shared by every part (scaled with its mesh). */
  edges: EdgesGeometry;
  lines: { normal: LineBasicMaterial; selected: LineBasicMaterial; invalid: LineBasicMaterial };
  highlight: MeshStandardMaterial;
  ghost: { valid: MeshStandardMaterial; invalid: MeshStandardMaterial };
  invalidOverlay: MeshStandardMaterial;
  /** One material per finish, created on first use and shared by all cabinets. */
  material: (f: Finish) => Material;
  /** Box of a real size (mm) with texture coordinates in real-world units; shared by every part of that size. */
  sizedBox: (sizeMm: [number, number, number], grainAxis: Axis | null, tileMm: number) => BoxGeometry;
};

const Ctx = createContext<CabinetResources | null>(null);

export const finishOfPart = (part: CabinetPart, catalog: MaterialCatalog): Finish => partFinish(part, findMaterial(catalog, part.materialId));

export const finishOfCountertop = (materialId: string | null, catalog: MaterialCatalog): Finish => finishFor(findMaterial(catalog, materialId), COUNTERTOP_DEFAULT);

const GEOMETRY_CACHE_LIMIT = 800;

/** Supplier texture image: repeats (UVs are in real-world tiles) and is colour data (sRGB). */
function loadTexture(url: string): Texture {
  const t = new TextureLoader().load(url);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Geometries and materials shared by every cabinet of the editor; all disposed when the 3D view unmounts. */
export function CabinetResourcesProvider({ children }: { children: ReactNode }) {
  const resources = useMemo(() => {
    const box = new BoxGeometry(1, 1, 1);
    const cache = new Map<string, Material>();
    const textures = new Map<string, Texture | null>();
    const geometries = new Map<string, BoxGeometry>();
    const translucent = (color: string, opacity: number) => new MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false });
    const texture = (kind: ProceduralKind | null, url: string | null): Texture | null => {
      const key = url ?? kind;
      if (!key) return null;
      if (!textures.has(key)) textures.set(key, url ? loadTexture(url) : createProceduralTexture(kind!));
      return textures.get(key) ?? null;
    };
    const value: CabinetResources & { cache: Map<string, Material>; textures: Map<string, Texture | null>; geometries: Map<string, BoxGeometry> } = {
      box,
      edges: new EdgesGeometry(box),
      lines: { normal: new LineBasicMaterial({ color: "#6b7280" }), selected: new LineBasicMaterial({ color: "#1e5b47" }), invalid: new LineBasicMaterial({ color: "#dc2626" }) },
      highlight: new MeshStandardMaterial({ color: "#3b82f6", roughness: 0.5, emissive: "#1d4ed8", emissiveIntensity: 0.35 }),
      ghost: { valid: translucent("#22c55e", 0.45), invalid: translucent("#ef4444", 0.45) },
      invalidOverlay: translucent("#ef4444", 0.22),
      cache,
      textures,
      geometries,
      material: (f) => {
        const key = finishKey(f);
        let m = cache.get(key);
        if (!m) {
          const common = {
            color: f.color,
            roughness: f.roughness,
            metalness: f.metalness,
            map: texture(f.texture, f.textureUrl),
            transparent: f.opacity < 1,
            opacity: f.opacity,
            depthWrite: f.opacity >= 1,
          };
          m = f.clearcoat > 0 || f.surface === "glass" ? new MeshPhysicalMaterial({ ...common, clearcoat: f.clearcoat, clearcoatRoughness: 0.15 }) : new MeshStandardMaterial(common);
          cache.set(key, m);
        }
        return m;
      },
      sizedBox: ([x, y, z], grainAxis, tileMm) => {
        const key = `${Math.round(x)}|${Math.round(y)}|${Math.round(z)}|${grainAxis ?? "-"}|${tileMm}`;
        let g = geometries.get(key);
        if (!g) {
          g = new BoxGeometry(x / 1000, y / 1000, z / 1000);
          g.setAttribute("uv", new BufferAttribute(boxProjectedUVs(g.attributes.position.array, g.attributes.normal.array, tileMm, grainAxis), 2));
          geometries.set(key, g);
          if (geometries.size > GEOMETRY_CACHE_LIMIT) {
            // Oldest sizes (from earlier edits) are released; three.js re-uploads one if it is drawn again.
            const [oldKey, old] = geometries.entries().next().value!;
            geometries.delete(oldKey);
            old.dispose();
          }
        }
        return g;
      },
    };
    return value;
  }, []);

  useEffect(
    () => () => {
      resources.box.dispose();
      resources.edges.dispose();
      Object.values(resources.lines).forEach((m) => m.dispose());
      resources.highlight.dispose();
      resources.ghost.valid.dispose();
      resources.ghost.invalid.dispose();
      resources.invalidOverlay.dispose();
      resources.cache.forEach((m) => m.dispose());
      resources.cache.clear();
      resources.textures.forEach((t) => t?.dispose());
      resources.textures.clear();
      resources.geometries.forEach((g) => g.dispose());
      resources.geometries.clear();
    },
    [resources],
  );

  return <Ctx.Provider value={resources}>{children}</Ctx.Provider>;
}

export function useCabinetResources(): CabinetResources {
  const value = useContext(Ctx);
  if (!value) throw new Error("useCabinetResources must be used inside CabinetResourcesProvider");
  return value;
}
