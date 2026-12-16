"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute } from "three";

import type { MeshData } from "../../three/mesh";
import { createVisualMaterials, disposeVisualMaterials, type VisualMaterials } from "../../three/visual-materials";

type SceneResources = { materials: VisualMaterials; box: BoxGeometry; cylinder: CylinderGeometry };

const ResourcesContext = createContext<SceneResources | null>(null);

/** Materials and unit geometries shared by every mesh of the viewer; disposed when the viewer unmounts. */
export function SceneResourcesProvider({ children }: { children: ReactNode }) {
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
  return <ResourcesContext.Provider value={resources}>{children}</ResourcesContext.Provider>;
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
    g.computeBoundingSphere();
    return g;
  }, [mesh]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}
