"use client";

import type { ThreeEvent } from "@react-three/fiber";
import { memo } from "react";

import type { CabinetPart } from "@/engines/cabinet";
import { partToBox } from "@/engines/cabinet/geometry";
import { mmToWorld } from "@/features/rooms/three/units";

import { cabinetExtents, countertopBox, generateCached } from "../../layout/placement";
import { placementToWorld } from "../../layout/scene";
import type { Countertop, PlacedCabinet } from "../../layout/types";
import type { MaterialCatalog } from "../../materials/catalog";
import { finishOfCountertop, finishOfPart, useCabinetResources } from "./cabinet-resources";

export type ItemPointerHandler = (id: string, event: ThreeEvent<PointerEvent>) => void;
export type ItemClickHandler = (id: string, event: ThreeEvent<MouseEvent>) => void;

type InspectState = { hidden: string[]; partKey: string | null; explode: number };

const NO_INSPECT: InspectState = { hidden: [], partKey: null, explode: 0 };

function Part({ part, explode, highlighted, catalog, line }: { part: CabinetPart; explode: number; highlighted: boolean; catalog: MaterialCatalog; line: "normal" | "selected" | "invalid" | null }) {
  const r = useCabinetResources();
  const b = partToBox(part, explode);
  const finish = finishOfPart(part, catalog);
  // Real-size geometry with real-world texture coordinates: textures keep their scale when the part is resized.
  const geometry = r.sizedBox([part.size.x, part.size.y, part.size.z], part.grain === "length" ? part.orientation.lengthAxis : null, finish.tileMm);
  return (
    <group position={b.center} name={`part:${part.key}`}>
      <mesh geometry={geometry} material={highlighted ? r.highlight : r.material(finish)} castShadow receiveShadow />
      {line && <lineSegments geometry={r.edges} material={r.lines[highlighted ? "selected" : line]} scale={b.size} raycast={() => null} />}
    </group>
  );
}

/**
 * One placed cabinet: the engine's parts in a group at the cabinet origin. Memoized on the cabinet object, so only a
 * changed cabinet re-renders; part geometry is the shared unit box scaled to the generated part size.
 */
export const PlacedCabinetMesh = memo(function PlacedCabinetMesh({
  cabinet,
  selected,
  invalid,
  inspect = NO_INSPECT,
  catalog,
  clean = false,
  onPointerDown,
  onClick,
}: {
  cabinet: PlacedCabinet;
  selected: boolean;
  invalid: boolean;
  inspect?: InspectState;
  catalog: MaterialCatalog;
  /** Presentation rendering: no outlines or problem overlays. */
  clean?: boolean;
  onPointerDown?: ItemPointerHandler;
  onClick?: ItemClickHandler;
}) {
  const r = useCabinetResources();
  const result = generateCached(cabinet.config);
  if (!result.ok) return null;
  const t = placementToWorld(cabinet.placement);
  const ext = cabinetExtents(cabinet.config);
  const line = clean ? null : invalid ? "invalid" : selected ? "selected" : "normal";
  return (
    <group
      position={t.position}
      rotation={[0, t.rotationY, 0]}
      name={`cabinet:${cabinet.id}`}
      onPointerDown={onPointerDown && ((e) => onPointerDown(cabinet.id, e))}
      onClick={onClick && ((e) => onClick(cabinet.id, e))}
    >
      {result.cabinet.parts.map((part) =>
        inspect.hidden.includes(part.key) ? null : (
          <Part key={part.key} part={part} explode={inspect.explode} highlighted={part.key === inspect.partKey} catalog={catalog} line={line} />
        ),
      )}
      {invalid && !clean && (
        <mesh
          geometry={r.box}
          material={r.invalidOverlay}
          position={[mmToWorld(ext.width / 2), mmToWorld(ext.height / 2), mmToWorld(ext.depth / 2)]}
          scale={[mmToWorld(ext.width + 10), mmToWorld(ext.height + 10), mmToWorld(ext.depth + 10)]}
          raycast={() => null}
        />
      )}
    </group>
  );
});

/** Cabinet following the pointer while it is being added (not part of the layout yet). */
export function GhostCabinet({ cabinet, valid }: { cabinet: PlacedCabinet; valid: boolean }) {
  const r = useCabinetResources();
  const result = generateCached(cabinet.config);
  if (!result.ok) return null;
  const t = placementToWorld(cabinet.placement);
  return (
    <group position={t.position} rotation={[0, t.rotationY, 0]} name="ghost">
      {result.cabinet.parts.map((part) => {
        const b = partToBox(part);
        return <mesh key={part.key} geometry={r.box} material={valid ? r.ghost.valid : r.ghost.invalid} position={b.center} scale={b.size} raycast={() => null} />;
      })}
    </group>
  );
}

export const CountertopMesh = memo(function CountertopMesh({
  top,
  selected,
  invalid,
  catalog,
  clean = false,
  onPointerDown,
}: {
  top: Countertop;
  selected: boolean;
  invalid: boolean;
  catalog: MaterialCatalog;
  clean?: boolean;
  onPointerDown?: ItemPointerHandler;
}) {
  const r = useCabinetResources();
  const box = countertopBox(top);
  const finish = finishOfCountertop(top.materialId, catalog);
  const t = placementToWorld({ xMm: box.origin.x, yMm: box.origin.y, elevationMm: box.bottomMm, rotationDeg: box.rotationDeg });
  const h = box.topMm - box.bottomMm;
  return (
    <group position={t.position} rotation={[0, t.rotationY, 0]} name={`countertop:${top.id}`} onPointerDown={onPointerDown && ((e) => onPointerDown(top.id, e))}>
      <group position={[mmToWorld(box.widthMm / 2), mmToWorld(h / 2), mmToWorld(box.depthMm / 2)]}>
        <mesh geometry={r.sizedBox([box.widthMm, h, box.depthMm], "x", finish.tileMm)} material={selected && !clean ? r.highlight : r.material(finish)} castShadow receiveShadow />
        {!clean && (
          <lineSegments
            geometry={r.edges}
            material={r.lines[invalid ? "invalid" : selected ? "selected" : "normal"]}
            scale={[mmToWorld(box.widthMm), mmToWorld(h), mmToWorld(box.depthMm)]}
            raycast={() => null}
          />
        )}
      </group>
    </group>
  );
});
