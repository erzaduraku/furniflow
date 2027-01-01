"use client";

import type { ThreeEvent } from "@react-three/fiber";
import { memo } from "react";

import { openingParts } from "../../three/opening-parts";
import type { ObstacleModel, OpeningModel, RoomModel } from "../../three/room-model";
import { mmToWorld } from "../../three/units";
import type { WallModel } from "../../three/wall-geometry";
import type { ItemKind } from "../../types";
import { useMeshGeometry, useSceneResources } from "./scene-resources";

export type SelectHandler = (item: { kind: ItemKind; id: string } | null) => void;

/** Click without dragging (orbiting must not change the selection). */
const clickHandler = (onSelect: SelectHandler, kind: ItemKind, id: string) => (e: ThreeEvent<MouseEvent>) => {
  if (e.delta > 4) return;
  e.stopPropagation();
  onSelect({ kind, id });
};

const WallMesh = memo(
  function WallMesh({ wall, selected, onSelect }: { wall: WallModel; selected: boolean; onSelect: SelectHandler }) {
    const { materials } = useSceneResources();
    const geometry = useMeshGeometry(wall.mesh);
    return (
      <mesh
        geometry={geometry}
        material={selected ? materials.selected : materials.wall}
        castShadow
        receiveShadow
        onClick={clickHandler(onSelect, "wall", wall.id)}
        name={`wall:${wall.id}`}
      />
    );
  },
  // Geometry is regenerated only when the wall's outline, height or openings change.
  (a, b) => a.wall.key === b.wall.key && a.selected === b.selected && a.onSelect === b.onSelect,
);

function OpeningMesh({ opening, selected, onSelect }: { opening: OpeningModel; selected: boolean; onSelect: SelectHandler }) {
  const { materials, box } = useSceneResources();
  const parts = openingParts(opening);
  return (
    <group position={opening.center} rotation={[0, opening.rotationY, 0]} onClick={clickHandler(onSelect, "opening", opening.id)} name={`opening:${opening.id}`}>
      {parts.map((part) => (
        <mesh
          key={part.key}
          name={part.key}
          geometry={box}
          material={selected && part.material !== "glass" ? materials.selected : materials[part.material]}
          position={part.position}
          scale={part.size}
          castShadow={part.material !== "glass"}
        />
      ))}
      {selected && parts.length === 0 && (
        // Plain passages: show the selected hole as a block.
        <mesh geometry={box} material={materials.hover} scale={[mmToWorld(opening.widthMm), mmToWorld(opening.heightMm), mmToWorld(opening.thicknessMm)]} />
      )}
    </group>
  );
}

function ObstacleMesh({ obstacle, selected, onSelect }: { obstacle: ObstacleModel; selected: boolean; onSelect: SelectHandler }) {
  const { materials, box, cylinder } = useSceneResources();
  return (
    <mesh
      geometry={obstacle.shape === "cylinder" ? cylinder : box}
      material={selected ? materials.selected : materials.obstacles[obstacle.type]}
      position={obstacle.center}
      rotation={[0, obstacle.rotationY, 0]}
      scale={obstacle.size}
      castShadow
      receiveShadow
      onClick={clickHandler(onSelect, "obstacle", obstacle.id)}
      name={`obstacle:${obstacle.id}`}
    />
  );
}

function Surface({ model, kind, onSelect }: { model: RoomModel; kind: "floor" | "ceiling"; onSelect: SelectHandler }) {
  const { materials } = useSceneResources();
  const geometry = useMeshGeometry(kind === "floor" ? model.floor : model.ceiling);
  return (
    <mesh
      geometry={geometry}
      material={materials[kind]}
      receiveShadow={kind === "floor"}
      name={kind}
      onClick={(e) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        onSelect(null);
      }}
    />
  );
}

export type SceneVisibility = { ceiling: boolean; walls: boolean; hiddenWallIds: string[] };

export function RoomScene({
  model,
  visibility,
  selected,
  onSelect,
}: {
  model: RoomModel;
  visibility: SceneVisibility;
  selected: { kind: ItemKind; id: string } | null;
  onSelect: SelectHandler;
}) {
  const visibleWall = (id: string) => visibility.walls && !visibility.hiddenWallIds.includes(id);
  const isSelected = (kind: ItemKind, id: string) => selected?.kind === kind && selected.id === id;

  return (
    <group name="room">
      <Surface model={model} kind="floor" onSelect={onSelect} />
      {visibility.ceiling && <Surface model={model} kind="ceiling" onSelect={onSelect} />}
      {model.walls.map((wall) =>
        visibleWall(wall.id) ? <WallMesh key={wall.id} wall={wall} selected={isSelected("wall", wall.id)} onSelect={onSelect} /> : null,
      )}
      {model.openings.map((o) =>
        visibleWall(o.wallId) ? <OpeningMesh key={o.id} opening={o} selected={isSelected("opening", o.id)} onSelect={onSelect} /> : null,
      )}
      {model.obstacles.map((o) => (
        <ObstacleMesh key={o.id} obstacle={o} selected={isSelected("obstacle", o.id)} onSelect={onSelect} />
      ))}
    </group>
  );
}
