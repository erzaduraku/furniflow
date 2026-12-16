import { DoubleSide, MeshStandardMaterial, MeshPhysicalMaterial, type Material } from "three";

import { OBSTACLE_COLORS } from "../components/canvas/palette";
import type { ObstacleType } from "../types";

/*
 * Visual (rendering) materials only. They are unrelated to manufacturing materials (boards, edging, prices),
 * which will live in their own module. Each surface is addressed by a key so textures or user-selected
 * finishes can replace an entry later without touching the scene code.
 */

export type SurfaceKey = "floor" | "wall" | "ceiling" | "doorFrame" | "doorLeaf" | "windowFrame" | "glass" | "selected" | "hover";

export type VisualMaterials = Record<SurfaceKey, Material> & { obstacles: Record<ObstacleType, Material> };

export function createVisualMaterials(): VisualMaterials {
  const obstacles = {} as Record<ObstacleType, Material>;
  for (const type of Object.keys(OBSTACLE_COLORS) as ObstacleType[]) {
    obstacles[type] = new MeshStandardMaterial({ color: OBSTACLE_COLORS[type], roughness: 0.6, metalness: 0.1 });
  }
  return {
    floor: new MeshStandardMaterial({ color: "#d6c7ae", roughness: 0.85 }),
    wall: new MeshStandardMaterial({ color: "#f1f0ec", roughness: 0.95 }),
    ceiling: new MeshStandardMaterial({ color: "#fafafa", roughness: 1, side: DoubleSide }),
    doorFrame: new MeshStandardMaterial({ color: "#e7e5e4", roughness: 0.6 }),
    doorLeaf: new MeshStandardMaterial({ color: "#a8a29e", roughness: 0.55 }),
    windowFrame: new MeshStandardMaterial({ color: "#f8fafc", roughness: 0.4 }),
    glass: new MeshPhysicalMaterial({ color: "#bae6fd", transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }),
    selected: new MeshStandardMaterial({ color: "#3b82f6", roughness: 0.6, emissive: "#1d4ed8", emissiveIntensity: 0.25 }),
    hover: new MeshStandardMaterial({ color: "#93c5fd", roughness: 0.7 }),
    obstacles,
  };
}

export function disposeVisualMaterials(materials: VisualMaterials) {
  const { obstacles, ...surfaces } = materials;
  for (const m of [...Object.values(surfaces), ...Object.values(obstacles)]) m.dispose();
}
