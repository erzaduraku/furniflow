"use client";

import { useGLTF } from "@react-three/drei";
import { memo, Suspense, useEffect, useMemo } from "react";
import { Mesh, type Material, type Object3D, type Texture } from "three";

import { mmToWorld } from "@/features/rooms/three/units";

import { placementToWorld } from "../../layout/scene";
import type { RoomObject } from "../../layout/types";
import { getCatalogObject, type CatalogObject } from "../../objects/catalog";
import { useCabinetResources } from "./cabinet-resources";
import type { ItemClickHandler, ItemPointerHandler } from "./layout-meshes";

/*
 * Fixed objects in the 3D scene. Loaded lazily (only rooms with objects fetch this chunk and the models), through
 * drei's shared GLTF cache with the meshopt decoder; every instance is a clone that shares geometry and materials.
 * Selection outlines and the loading placeholder use the catalog bounds, never the model's geometry.
 */

/** Models loaded while the layer was mounted; released (GPU memory and cache) when it unmounts. */
const loaded = new Map<string, Object3D>();

function disposeModel(root: Object3D) {
  const materials = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value && typeof value === "object" && (value as Texture).isTexture) (value as Texture).dispose();
    m.dispose();
  }
}

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url, false, true);
  useEffect(() => {
    loaded.set(url, scene);
  }, [url, scene]);
  const clone = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);
  return <primitive object={clone} />;
}

/** Box of the catalog bounds in model space (world units), for outlines and the placeholder. */
function boundsBox(c: CatalogObject): { center: [number, number, number]; size: [number, number, number] } {
  const { min, max } = c.bounds;
  return {
    center: [mmToWorld((min[0] + max[0]) / 2), mmToWorld((min[1] + max[1]) / 2), mmToWorld((min[2] + max[2]) / 2)],
    size: [mmToWorld(max[0] - min[0]), mmToWorld(max[1] - min[1]), mmToWorld(max[2] - min[2])],
  };
}

function Placeholder({ c }: { c: CatalogObject }) {
  const r = useCabinetResources();
  const b = boundsBox(c);
  return <mesh geometry={r.box} material={r.ghost.valid} position={b.center} scale={b.size} raycast={() => null} />;
}

export const RoomObjectMesh = memo(function RoomObjectMesh({
  object,
  selected,
  invalid,
  clean = false,
  onPointerDown,
  onClick,
}: {
  object: RoomObject;
  selected: boolean;
  invalid: boolean;
  clean?: boolean;
  onPointerDown?: ItemPointerHandler;
  onClick?: ItemClickHandler;
}) {
  const r = useCabinetResources();
  const c = getCatalogObject(object.catalogId);
  if (!c) return null;
  const t = placementToWorld(object.placement);
  const b = boundsBox(c);
  const line = clean ? null : invalid ? "invalid" : selected ? "selected" : null;
  return (
    <group
      position={t.position}
      rotation={[0, t.rotationY, 0]}
      name={`object:${object.id}`}
      onPointerDown={onPointerDown ? (e) => onPointerDown(object.id, e) : undefined}
      onClick={onClick ? (e) => onClick(object.id, e) : undefined}
    >
      <Suspense fallback={<Placeholder c={c} />}>
        <Model url={c.glb} />
      </Suspense>
      {line && <lineSegments geometry={r.edges} material={r.lines[line]} position={b.center} scale={b.size} raycast={() => null} />}
    </group>
  );
});

/** Object being placed from the library: the model plus a green/red outline. */
export function GhostObject({ object, valid }: { object: RoomObject; valid: boolean }) {
  const r = useCabinetResources();
  const c = getCatalogObject(object.catalogId);
  if (!c) return null;
  const t = placementToWorld(object.placement);
  const b = boundsBox(c);
  return (
    <group position={t.position} rotation={[0, t.rotationY, 0]} name="ghost-object">
      <Suspense fallback={null}>
        <Model url={c.glb} />
      </Suspense>
      <mesh geometry={r.box} material={valid ? r.ghost.valid : r.ghost.invalid} position={b.center} scale={b.size} raycast={() => null} />
    </group>
  );
}

/** All fixed objects of the layout (default export: loaded with React.lazy). */
export default function RoomObjectsLayer({
  objects,
  selectedId,
  invalidIds,
  dragId,
  dragInvalid,
  clean,
  ghost,
  onPointerDown,
  onClick,
}: {
  objects: RoomObject[];
  selectedId: string | null;
  invalidIds: Set<string>;
  dragId: string | null;
  dragInvalid: boolean;
  clean: boolean;
  ghost: { object: RoomObject; valid: boolean } | null;
  onPointerDown?: ItemPointerHandler;
  onClick?: ItemClickHandler;
}) {
  useEffect(
    () => () => {
      for (const [url, scene] of loaded) {
        disposeModel(scene);
        useGLTF.clear(url);
      }
      loaded.clear();
    },
    [],
  );
  return (
    <group name="room-objects">
      {objects.map((o) => (
        <RoomObjectMesh
          key={o.id}
          object={o}
          selected={selectedId === o.id}
          invalid={o.id === dragId ? dragInvalid : invalidIds.has(o.id)}
          clean={clean}
          onPointerDown={onPointerDown}
          onClick={onClick}
        />
      ))}
      {ghost && <GhostObject object={ghost.object} valid={ghost.valid} />}
    </group>
  );
}
