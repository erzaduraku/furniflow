"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { BoxGeometry, EdgesGeometry, LineBasicMaterial, MeshStandardMaterial } from "three";

import type { CabinetPart } from "@/engines/cabinet";

import { findMaterial, type MaterialCatalog } from "../../materials/catalog";
import { DEFAULT_PREVIEW_COLORS, HARDWARE_PREVIEW_COLOR } from "../../preview-materials";

type Appearance = { color: string; roughness: number; metalness: number };

type CabinetResources = {
  box: BoxGeometry;
  /** Outline of the unit box, shared by every part (scaled with its mesh). */
  edges: EdgesGeometry;
  lines: { normal: LineBasicMaterial; selected: LineBasicMaterial; invalid: LineBasicMaterial };
  highlight: MeshStandardMaterial;
  ghost: { valid: MeshStandardMaterial; invalid: MeshStandardMaterial };
  invalidOverlay: MeshStandardMaterial;
  /** One material per appearance, created on first use and shared by all cabinets. */
  material: (a: Appearance) => MeshStandardMaterial;
};

const Ctx = createContext<CabinetResources | null>(null);

export function appearanceOf(part: CabinetPart, catalog: MaterialCatalog): Appearance {
  if (part.kind === "hardware" || !part.materialSlot) return { color: HARDWARE_PREVIEW_COLOR, roughness: 0.35, metalness: 0.6 };
  const m = findMaterial(catalog, part.materialId);
  return { color: m?.color ?? DEFAULT_PREVIEW_COLORS[part.materialSlot], roughness: m?.roughness ?? 0.65, metalness: 0 };
}

export function materialAppearance(materialId: string | null, catalog: MaterialCatalog, fallback: string): Appearance {
  const m = findMaterial(catalog, materialId);
  return { color: m?.color ?? fallback, roughness: m?.roughness ?? 0.5, metalness: 0 };
}

/** Geometries and materials shared by every cabinet of the editor; all disposed when the 3D view unmounts. */
export function CabinetResourcesProvider({ children }: { children: ReactNode }) {
  const resources = useMemo<CabinetResources & { cache: Map<string, MeshStandardMaterial> }>(() => {
    const box = new BoxGeometry(1, 1, 1);
    const cache = new Map<string, MeshStandardMaterial>();
    const translucent = (color: string, opacity: number) => new MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false });
    return {
      box,
      edges: new EdgesGeometry(box),
      lines: { normal: new LineBasicMaterial({ color: "#6b7280" }), selected: new LineBasicMaterial({ color: "#1d4ed8" }), invalid: new LineBasicMaterial({ color: "#dc2626" }) },
      highlight: new MeshStandardMaterial({ color: "#3b82f6", roughness: 0.5, emissive: "#1d4ed8", emissiveIntensity: 0.35 }),
      ghost: { valid: translucent("#22c55e", 0.45), invalid: translucent("#ef4444", 0.45) },
      invalidOverlay: translucent("#ef4444", 0.22),
      cache,
      material: (a) => {
        const key = `${a.color}|${a.roughness}|${a.metalness}`;
        let m = cache.get(key);
        if (!m) {
          m = new MeshStandardMaterial({ color: a.color, roughness: a.roughness, metalness: a.metalness });
          cache.set(key, m);
        }
        return m;
      },
    };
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
