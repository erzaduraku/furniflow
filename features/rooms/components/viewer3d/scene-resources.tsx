"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, type Material } from "three";

import type { MeshData } from "../../three/mesh";
import { createVisualMaterials, disposeVisualMaterials, type SurfaceKey, type VisualMaterials } from "../../three/visual-materials";

type SceneResources = { materials: VisualMaterials; box: BoxGeometry; cylinder: CylinderGeometry };

const ResourcesContext = createContext<SceneResources | null>(null);

/**
 * Materials and unit geometries shared by every mesh of the viewer; disposed when the viewer unmounts.
 * `overrides` replaces surface materials (e.g. a textured floor); they belong to the caller, which disposes them.
 */
export function SceneResourcesProvider({ children, overrides }: { children: ReactNode; overrides?: Partial<Record<SurfaceKey, Material>> }) {
  const resources = useMemo<SceneResources>(
    () => ({ materials: createVisualMaterials(), box: new BoxGeometry(1, 1, 1), cylinder: new CylinderGeometry(0.5, 0.5, 1, 24) }),
    [],
  );
  useEffect(
    () => () => {
      disposeVisualMaterials(resources.materials);
      resources.box.dispose();
      resources.cylinder.dispose();
    },
    [resources],
  );
  const value = useMemo(() => (overrides ? { ...resources, materials: { ...resources.materials, ...overrides } } : resources), [resources, overrides]);
  return <ResourcesContext.Provider value={value}>{children}</ResourcesContext.Provider>;
}

export function useSceneResources(): SceneResources {
  const value = useContext(ResourcesContext);
  if (!value) throw new Error("useSceneResources must be used inside SceneResourcesProvider");
  return value;
}

/** GPU geometry for generated mesh data; disposed when the data changes or the mesh unmounts. */
export function useMeshGeometry(mesh: MeshData): BufferGeometry {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(mesh.positions, 3));
    g.setAttribute("normal", new Float32BufferAttribute(mesh.normals, 3));
    // Texture coordinates in metres (horizontal faces: x/z, vertical faces: along the face and up), for tiled textures.
    const uv = new Float32Array((mesh.positions.length / 3) * 2);
    for (let i = 0; i < mesh.positions.length / 3; i++) {
      const [x, y, z] = [mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]];
      const [nx, ny, nz] = [Math.abs(mesh.normals[i * 3]), Math.abs(mesh.normals[i * 3 + 1]), Math.abs(mesh.normals[i * 3 + 2])];
      if (ny >= nx && ny >= nz) uv.set([x, z], i * 2);
      else uv.set([nx >= nz ? z : x, y], i * 2);
    }
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.computeBoundingSphere();
    return g;
  }, [mesh]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}
